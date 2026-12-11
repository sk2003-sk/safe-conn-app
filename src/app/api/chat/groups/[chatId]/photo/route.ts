import sharp from 'sharp';
import { bearerAccess, cookieAccess } from '@/lib/serverAuth';
import { getServerIdentity } from '@/lib/serverSession';
import { PublishError, serviceClient } from '@/lib/serverPublish';
import { GROUP_PHOTO_INPUT_LIMIT, GROUP_PHOTO_TYPES } from '@/lib/groupPhoto';

export const runtime = 'nodejs';

const uuid = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const headers = { 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' };
type Context = { params: Promise<{ chatId: string }> };

export async function GET(request: Request, { params }: Context) {
  const [{ chatId }, { client, uid, assuranceLevel }] = await Promise.all([params, getServerIdentity()]);
  if (!uid) return new Response(null, { status: 401, headers });
  if (!uuid.test(chatId)) return new Response(null, { status: 404, headers });
  const access = await cookieAccess(client, assuranceLevel);
  if (access !== 'allowed') return new Response(null, { status: access === 'challenge' ? 403 : access === 'unauthenticated' ? 401 : 503, headers });

  const version = new URL(request.url).searchParams.get('v');
  if (!version || !uuid.test(version)) return new Response(null, { status: 404, headers });
  const { data, error } = await client.from('group_chat_photos').select('webp_base64')
    .eq('chat_id', chatId).eq('version', version).maybeSingle();
  if (error) return new Response(null, { status: 503, headers });
  if (!data) return new Response(null, { status: 404, headers });
  return new Response(Uint8Array.from(Buffer.from(data.webp_base64, 'base64')), {
    headers: { ...headers, 'Content-Type': 'image/webp', 'Cross-Origin-Resource-Policy': 'same-origin' },
  });
}

async function readPhoto(request: Request) {
  if (!GROUP_PHOTO_TYPES.includes(request.headers.get('content-type') || '')) {
    throw new PublishError('Choose a JPEG, PNG, or WebP image.', 415);
  }
  const reader = request.body?.getReader();
  if (!reader) throw new PublishError('Choose an image to upload.', 400);
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > GROUP_PHOTO_INPUT_LIMIT) {
        await reader.cancel();
        throw new PublishError('Choose an image no larger than 2 MB.', 413);
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  try {
    const image = sharp(Buffer.concat(chunks), { limitInputPixels: 32_000_000 });
    const { format } = await image.metadata();
    if (format !== 'jpeg' && format !== 'png' && format !== 'webp') throw new Error('Unsupported raster format');
    const bytes = await image.rotate().resize(256, 256, { fit: 'cover', withoutEnlargement: true }).webp({ quality: 78 }).toBuffer();
    if (bytes.length > 128 * 1024) throw new Error('Image is too large');
    return bytes.toString('base64');
  } catch {
    throw new PublishError('This image could not be processed. Choose a JPEG, PNG, or WebP photo.', 422);
  }
}

async function update(request: Request, { params }: Context, remove: boolean) {
  try {
    const { chatId } = await params;
    const access = await bearerAccess(request.headers.get('authorization')?.match(/^Bearer\s+(.+)$/i)?.[1]?.trim() ?? null);
    if (access.status === 'challenge') throw new PublishError('Verify your authenticator first.', 403);
    if (access.status !== 'allowed') throw new PublishError('Sign in to change the group photo.', 401);
    if (!uuid.test(chatId)) throw new PublishError('This group is unavailable.', 404);
    const { data: group, error: groupError } = await access.client.from('chats').select('chat_type,group_admin_ids').eq('id', chatId).maybeSingle();
    if (groupError) throw new PublishError('Group photos are temporarily unavailable.', 503);
    if (!group || group.chat_type !== 'group') throw new PublishError('This group is unavailable.', 404);
    if (!group.group_admin_ids.includes(access.user.id)) throw new PublishError('Only group admins can change the photo.', 403);

    const photo = remove ? null : await readPhoto(request);
    const { data, error } = await serviceClient().rpc('set_group_chat_photo', {
      target_chat: chatId, actor: access.user.id, photo_base64: photo,
    });
    if (error) throw new PublishError('Could not save the group photo. Try again.', 503);
    if (!data) throw new PublishError('Only current group admins can change the photo.', 403);
    return new Response(null, { status: 204, headers });
  } catch (error) {
    const failure = error instanceof PublishError ? error : new PublishError('Could not update the group photo.', 500);
    return Response.json({ message: failure.message }, { status: failure.status, headers });
  }
}

export async function POST(request: Request, context: Context) {
  return update(request, context, false);
}

export async function DELETE(request: Request, context: Context) {
  return update(request, context, true);
}
