import { ECDH } from 'node:crypto';
import { bearerAccess } from '@/lib/serverAuth';
import { serviceClient } from '@/lib/serverPublish';
import { parsePushEndpoint } from '@/lib/webPush';

const headers = { 'Cache-Control': 'private, no-store' };

async function update(request: Request, remove: boolean) {
  const token = request.headers.get('authorization')?.match(/^Bearer\s+(.+)$/i)?.[1]?.trim() ?? null;
  const access = await bearerAccess(token);
  if (access.status !== 'allowed') return Response.json({ message: 'Verify your sign-in first.' }, { status: access.status === 'challenge' ? 403 : 401, headers });
  if (!remove && (!process.env.VAPID_PUBLIC_KEY || !process.env.VAPID_PRIVATE_KEY)) {
    return Response.json({ message: 'Browser alerts are temporarily unavailable.' }, { status: 503, headers });
  }
  const body = await request.json().catch(() => null);
  const endpoint = parsePushEndpoint(body?.endpoint);
  if (!endpoint) return Response.json({ message: 'This browser push service is unsupported.' }, { status: 400, headers });

  try {
    const admin = serviceClient();
    if (remove) {
      const { error } = await admin.from('web_push_subscriptions').delete().eq('user_id', access.user.id).eq('endpoint', endpoint);
      if (error) throw error;
    } else {
      const { p256dh, auth } = body?.keys ?? {};
      if (typeof p256dh !== 'string' || !/^[\w-]{87}$/.test(p256dh) || Buffer.from(p256dh, 'base64url')[0] !== 4
        || typeof auth !== 'string' || !/^[\w-]{22}$/.test(auth)) {
        return Response.json({ message: 'This browser subscription is invalid.' }, { status: 400, headers });
      }
      try { ECDH.convertKey(Buffer.from(p256dh, 'base64url'), 'prime256v1'); } catch {
        return Response.json({ message: 'This browser subscription is invalid.' }, { status: 400, headers });
      }
      const { data, error } = await admin.rpc('save_web_push_subscription', {
        actor: access.user.id, target: endpoint, public_key: p256dh, secret: auth,
      });
      if (error) throw error;
      if (!data) return Response.json({ message: 'This account has reached its browser alert limit.' }, { status: 409, headers });
    }
    return new Response(null, { status: 204, headers });
  } catch {
    return Response.json({ message: 'Could not update browser alerts. Try again.' }, { status: 503, headers });
  }
}

export async function POST(request: Request) { return update(request, false); }
export async function DELETE(request: Request) { return update(request, true); }
