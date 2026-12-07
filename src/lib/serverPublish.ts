import { createClient } from '@supabase/supabase-js';
import OpenAI from 'openai';
import { localModeration } from '@/lib/moderationFallback';
import { bearerAccess } from '@/lib/serverAuth';
import { url } from '@/lib/supabaseConfig';
import type { StorySticker } from '@/types';

const MAX_TEXT = 4000;
const MAX_IMAGE_CHARS = 9 * 1024 * 1024;
const MAX_STORED_IMAGE_BYTES = 6 * 1024 * 1024;
const CATEGORY_LABELS: Record<string, string> = {
  harassment: 'Harassment', 'harassment/threatening': 'Threatening harassment',
  hate: 'Hate speech', 'hate/threatening': 'Hateful threats', illicit: 'Illegal activity',
  'illicit/violent': 'Violent illegal activity', 'self-harm': 'Self-harm',
  'self-harm/intent': 'Self-harm intent', 'self-harm/instructions': 'Self-harm instructions',
  sexual: 'Sexual content', 'sexual/minors': 'Sexual content involving minors',
  violence: 'Violence', 'violence/graphic': 'Graphic violence',
};

let keyRejected = false;

export class PublishError extends Error {
  constructor(message: string, readonly status: number, readonly flagged = false, readonly reasons: string[] = []) {
    super(message);
  }
}

export function serviceClient() {
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!serviceRoleKey) throw new PublishError('Publishing is temporarily unavailable.', 503);
  return createClient(url, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
}

export async function authenticatePublisher(accessToken: string | null) {
  if (!accessToken) throw new PublishError('Sign in to publish.', 401);
  const access = await bearerAccess(accessToken);
  if (access.status === 'challenge') throw new PublishError('Verify your authenticator before publishing.', 403);
  if (access.status !== 'allowed') throw new PublishError('Your session expired. Sign in again.', 401);
  return access.user;
}

export function validatePublishMedia(input: {
  kind: 'post' | 'story'; userId: string; fileUrl: unknown; fileType: unknown; images: string[];
}) {
  const { kind, userId, fileUrl, fileType, images } = input;
  if (fileUrl == null && fileType == null) {
    if (images.length) throw new PublishError('Unexpected media safety data.', 400);
    if (kind === 'story') throw new PublishError('Choose a photo or video for your story.', 400);
    return { fileUrl: null, fileType: null };
  }
  const allowedTypes = kind === 'story' ? ['image', 'video'] : ['image', 'video', 'audio', 'document', 'unknown'];
  if (typeof fileUrl !== 'string' || !allowedTypes.includes(String(fileType))) {
    throw new PublishError('Unsupported media attachment.', 400);
  }
  if (kind === 'story') {
    if (!new RegExp(`^story-media:${userId}/stories/[A-Za-z0-9_.-]+$`).test(fileUrl)) {
      throw new PublishError('That Story media does not belong to your account.', 403);
    }
  } else {
    let mediaUrl: URL;
    try { mediaUrl = new URL(fileUrl); } catch { throw new PublishError('Invalid media URL.', 400); }
    const supabaseOrigin = new URL(url).origin;
    const ownStorageObject = mediaUrl.origin === supabaseOrigin
      && mediaUrl.pathname.startsWith(`/storage/v1/object/public/media/${userId}/posts/`)
      && !mediaUrl.pathname.includes('..');
    const cloudName = process.env.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME;
    const cloudinaryObject = Boolean(cloudName) && mediaUrl.origin === 'https://res.cloudinary.com'
      && mediaUrl.pathname.startsWith(`/${cloudName}/`)
      && /\/(?:image|video|raw)\/upload\//.test(mediaUrl.pathname);
    if ((!ownStorageObject && !cloudinaryObject) || mediaUrl.search || mediaUrl.hash) {
      throw new PublishError('That media attachment is not a valid post upload.', 403);
    }
  }
  if (fileType === 'image' && images.length) throw new PublishError('Unexpected photo safety data.', 400);
  if (fileType === 'video' && images.length !== 3) {
    throw new PublishError('The video safety check is incomplete. Please choose it again.', 400);
  }
  if (!['image', 'video'].includes(String(fileType)) && images.length) {
    throw new PublishError('Unexpected media safety data.', 400);
  }
  return { fileUrl: fileUrl as string, fileType: fileType as string };
}

export async function moderateForPublish(text: string, images: string[]) {
  if (text.length > MAX_TEXT) throw new PublishError('Use 4,000 characters or fewer.', 413);
  if (images.length > 3 || images.some((image) => image.length > MAX_IMAGE_CHARS
    || !/^data:image\/(?:jpeg|png|webp|gif);base64,[A-Za-z0-9+/]+=*$/.test(image))) {
    throw new PublishError('The media safety check is invalid. Please choose the media again.', 400);
  }

  const apiKey = process.env.OPENAI_API_KEY;
  if (apiKey && !keyRejected) {
    try {
      const input: Array<{ type: 'text'; text: string } | { type: 'image_url'; image_url: { url: string } }> = [];
      if (text) input.push({ type: 'text', text });
      for (const image of images) input.push({ type: 'image_url', image_url: { url: image } });
      const result = await new OpenAI({ apiKey }).moderations.create({ model: 'omni-moderation-latest', input: input as never });
      const first = result.results[0];
      if (!first) throw new Error('Moderation provider returned no result.');
      const reasons = Object.entries(first.categories || {}).filter(([, flagged]) => Boolean(flagged))
        .map(([category]) => CATEGORY_LABELS[category] || category.replace(/[/_]/g, ' '));
      return { flagged: Boolean(first.flagged), reasons };
    } catch (error) {
      const status = (error as { status?: number }).status;
      if (status === 401 || status === 403) keyRejected = true;
      if (images.length) throw new PublishError('Photo and video safety checks are unavailable right now. Try again later.', 503);
    }
  } else if (images.length) {
    throw new PublishError('Photo and video safety checks are unavailable right now. Try again later.', 503);
  }

  const local = localModeration(text);
  return { flagged: local.flagged, reasons: local.reasons };
}

export async function storedImageForModeration(input: { kind: 'post' | 'story'; userId: string; fileUrl: string }) {
  const admin = serviceClient();
  let bucket: string;
  let path: string;
  if (input.kind === 'story') {
    bucket = 'story-media';
    path = input.fileUrl.slice(`story-media:${input.userId}/`.length);
  } else {
    bucket = 'media';
    const pathname = new URL(input.fileUrl).pathname;
    const prefix = '/storage/v1/object/public/media/';
    try { path = decodeURIComponent(pathname.slice(prefix.length)); }
    catch { throw new PublishError('Could not verify the uploaded photo.', 400); }
  }
  const { data, error } = await admin.storage.from(bucket).download(path);
  if (error || !data) throw new PublishError('Could not verify the uploaded photo.', 400);
  if (data.size > MAX_STORED_IMAGE_BYTES) {
    throw new PublishError('Photos must be 6 MB or smaller after upload so they can be safety checked.', 413);
  }
  const mime = data.type.toLowerCase().split(';')[0];
  if (!['image/jpeg', 'image/png', 'image/webp', 'image/gif'].includes(mime)) {
    throw new PublishError('This photo format cannot be safety checked. Choose a JPEG, PNG, WebP, or GIF.', 415);
  }
  const bytes = Buffer.from(await data.arrayBuffer());
  return `data:${mime};base64,${bytes.toString('base64')}`;
}

export async function publishContent(input: {
  kind: 'post' | 'story'; userId: string; caption: string; fileUrl: string | null; fileType: string | null;
  visibility?: 'public' | 'private';
  stickers?: StorySticker[];
} | { kind: 'note'; userId: string; text: string }) {
  const admin = serviceClient();
  if (input.kind === 'note') {
    const { data, error } = await admin.from('notes').upsert({
      user_id: input.userId,
      text: input.text,
      created_at: new Date().toISOString(),
      expires_at: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
    }, { onConflict: 'user_id' }).select('id').single();
    if (error) throw new PublishError('Could not publish your note.', 400);
    return data;
  }
  if (input.kind === 'post') {
    const { data, error } = await admin.from('posts').insert({ user_id: input.userId, caption: input.caption,
      file_url: input.fileUrl, file_type: input.fileType }).select('id').single();
    if (error) throw new PublishError('Could not publish that post.', 400);
    return data;
  }
  const { data, error } = await admin.from('stories').insert({ user_id: input.userId,
    file_url: input.fileUrl, file_type: input.fileType, visibility: input.visibility ?? 'private',
    stickers: input.stickers ?? [] }).select('id').single();
  if (error) throw new PublishError('Could not publish that story.', 400);
  return data;
}

export async function publishBroadcastMessage(input: { channelId: string; userId: string; body: string }) {
  const admin = serviceClient();
  const { data: ownerMembership, error: membershipError } = await admin.from('broadcast_channel_members')
    .select('channel_id').eq('channel_id', input.channelId).eq('user_id', input.userId).eq('role', 'owner').maybeSingle();
  if (membershipError || !ownerMembership) throw new PublishError('Only the channel owner can publish updates.', 403);
  const { data, error } = await admin.from('broadcast_messages').insert({
    channel_id: input.channelId, sender_id: input.userId, body: input.body,
  }).select('id').single();
  if (error) throw new PublishError('Could not publish that channel update.', 400);
  return data;
}

export async function updateMessageText(input: {
  chatId: string; messageId: string; userId: string; expectedEdit: string | null; text: string;
}) {
  const { data, error } = await serviceClient().rpc('edit_chat_message', {
    target_chat: input.chatId,
    target_message: input.messageId,
    author: input.userId,
    expected_edit: input.expectedEdit,
    new_text: input.text,
  });
  if (error) throw new PublishError('Could not save the edit. Try again.', 503);
  if (!data || typeof data.editedAt !== 'string' || typeof data.text !== 'string') {
    throw new PublishError('This message is unavailable or has changed. Reopen it to edit again.', 409);
  }
  return { editedAt: data.editedAt as string, text: data.text as string };
}
