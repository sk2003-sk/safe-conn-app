import webpush from 'web-push';
import { serviceClient } from '@/lib/serverPublish';
import { parsePushEndpoint } from '@/lib/webPush';

export const runtime = 'nodejs';
const uuid = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
type Device = { user_id: string; endpoint: string; p256dh: string; auth_key: string };

export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  const job = body?.job;
  if (typeof job !== 'string' || !uuid.test(job)) return new Response(null, { status: 400 });
  const publicKey = process.env.VAPID_PUBLIC_KEY;
  const privateKey = process.env.VAPID_PRIVATE_KEY;
  if (!publicKey || !privateKey) {
    console.error('Web Push delivery keys are missing');
    return new Response(null, { status: 503 });
  }

  try {
    const admin = serviceClient();
    const { data, error, status } = await admin.rpc('claim_web_push_job', { target: job });
    if (error) {
      console.error('Web Push job claim failed', { status, code: error.code ?? null });
      return new Response(null, { status: 503 });
    }
    if (!Array.isArray(data)) return new Response(null, { status: 204 });

    const statuses = await Promise.all((data as Device[]).map(async (device) => {
      const endpoint = parsePushEndpoint(device.endpoint);
      if (!endpoint) return true;
      let details;
      try {
        details = webpush.generateRequestDetails({ endpoint, keys: { p256dh: device.p256dh, auth: device.auth_key } },
          JSON.stringify({ id: job }), {
            TTL: 300, topic: job.replaceAll('-', ''),
            vapidDetails: { subject: 'https://sma-app-3.vercel.app', publicKey, privateKey },
          });
      } catch {
        console.error('Invalid push encryption configuration or subscription');
        return true;
      }
      const response = await fetch(endpoint, {
        method: 'POST', headers: details.headers as Record<string, string>, body: new Uint8Array(details.body ?? []),
        redirect: 'error', signal: AbortSignal.timeout(5000),
      }).catch(() => null);
      if (!response) return false;
      await response.body?.cancel().catch(() => {});
      if (response.status === 429 || response.status >= 500) return false;
      if (response.status === 404 || response.status === 410) {
        await admin.from('web_push_subscriptions').delete().eq('endpoint', endpoint)
          .eq('user_id', device.user_id).eq('p256dh', device.p256dh).eq('auth_key', device.auth_key);
      }
      return true;
    }));
    if (statuses.every(Boolean)) await admin.from('web_push_jobs').delete().eq('id', job);
    return new Response(null, { status: 204 });
  } catch {
    console.error('Web Push delivery service is unavailable');
    return new Response(null, { status: 503 });
  }
}
