import { randomUUID } from 'node:crypto';
import type { SupabaseClient } from '@supabase/supabase-js';
import { moderateForPublish, PublishError, serviceClient } from './serverPublish';
import { storyReplyBody } from './storyTimeline.mjs';

export async function forwardChatMessage(input: {
  user: SupabaseClient; actor: string; sourceChat: string; sourceMessage: string; destinationChat: string; requestId: string;
}) {
  const { user, actor, sourceChat, sourceMessage, destinationChat, requestId } = input;
  const [destination, original, existing] = await Promise.all([
    user.from('chats').select('id').eq('id', destinationChat).maybeSingle(),
    user.from('messages').select('content,file_url,file_type,ai_response,edited_at,forwarded')
      .eq('chat_id', sourceChat).eq('id', sourceMessage).is('unsent_at', null).maybeSingle(),
    user.from('messages').select('id').eq('chat_id', destinationChat).eq('sender_id', actor)
      .eq('id', requestId).eq('forwarded', true).maybeSingle(),
  ]);
  if (destination.error || original.error || existing.error) throw new PublishError('Forwarding is temporarily unavailable.', 503);
  if (existing.data) return existing.data.id as string;
  if (!destination.data || !original.data) throw new PublishError('This message or destination is unavailable.', 404);

  const source = original.data;
  const { text } = storyReplyBody(source.content, source.ai_response?.storyId, source.forwarded);
  if (!source.file_url && !text.trim()) throw new PublishError('There is nothing to forward.', 400);
  if (text.trim() && (await moderateForPublish(text, [])).flagged) {
    throw new PublishError('This message may break the community rules and could not be forwarded.', 422);
  }

  const admin = serviceClient();
  const storage = admin.storage.from('chat-media');
  let copyPath: string | null = null;
  if (source.file_url) {
    const [owner, folder, chat, filename, extra] = source.file_url.split('/');
    const fileTypes = ['image', 'video', 'audio', 'document', 'unknown'];
    if (!owner || folder !== 'chats' || chat !== sourceChat || !filename || extra !== undefined || !fileTypes.includes(source.file_type)) {
      throw new PublishError('This attachment is unavailable for forwarding.', 409);
    }
    const safeFilename = filename.replace(/[^a-zA-Z0-9._-]/g, '_').slice(-100);
    copyPath = `${actor}/chats/${destinationChat}/forwarded-${requestId}-${randomUUID()}-${safeFilename}`;
    const { error } = await storage.copy(source.file_url, copyPath, { copyMetadata: true });
    if (error) throw new PublishError('Could not copy the private attachment. Try again.', 503);
  }

  const { data, error } = await admin.rpc('forward_chat_message', {
    actor, source_chat: sourceChat, source_message: sourceMessage, destination_chat: destinationChat,
    forwarded_message: requestId, expected_edit: source.edited_at, attachment_copy: copyPath,
  });
  if (error) {
    // The database may have committed before the response was interrupted. A retry uses the same message ID.
    throw new PublishError('Could not confirm that the message was forwarded. Try again.', 503);
  }
  if (copyPath && data?.path !== copyPath) {
    const unused = await storage.remove([copyPath]);
    if (unused.error) console.error('Could not remove an unused forwarded attachment', unused.error.name);
  }
  if (data?.id !== requestId) throw new PublishError('The message or destination changed and is unavailable.', 409);
  return requestId;
}

export async function unsendChatMessage(actor: string, chatId: string, messageId: string) {
  const admin = serviceClient();
  const { data, error } = await admin.rpc('unsend_chat_message', {
    actor, target_chat: chatId, target_message: messageId,
  });
  if (error) throw new PublishError('Could not confirm the message was unsent. Try again.', 503);
  if (data?.id !== messageId) throw new PublishError('This message is unavailable.', 404);
  if (typeof data.path !== 'string') return { attachmentCleanupPending: false };

  const storage = admin.storage.from('chat-media');
  const { error: removalError } = await storage.remove([data.path]);
  if (removalError) {
    // Another retry may have removed the object before this request finished.
    const exists = await storage.exists(data.path).then((result) => result.data).catch(() => true);
    if (exists) return { attachmentCleanupPending: true };
  }

  const { error: recordError } = await admin.from('retired_chat_attachments')
    .update({ purged_at: new Date().toISOString() }).eq('message_id', messageId);
  if (recordError) console.error('Could not record removed chat attachment', recordError.code);
  return { attachmentCleanupPending: false };
}
