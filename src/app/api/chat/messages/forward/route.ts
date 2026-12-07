import { NextRequest, NextResponse } from 'next/server';
import { bearerAccess } from '@/lib/serverAuth';
import { forwardChatMessage } from '@/lib/serverChat';
import { PublishError } from '@/lib/serverPublish';

export const runtime = 'nodejs';

const headers = { 'Cache-Control': 'no-store' };
const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

function id(value: unknown) {
  if (typeof value !== 'string' || !uuid.test(value)) throw new PublishError('Choose a valid message and conversation.', 400);
  return value.toLowerCase();
}

export async function POST(request: NextRequest) {
  try {
    const token = request.headers.get('authorization')?.match(/^Bearer\s+(.+)$/i)?.[1]?.trim() ?? null;
    const access = await bearerAccess(token);
    if (access.status === 'challenge') throw new PublishError('Verify your authenticator before forwarding a message.', 403);
    if (access.status !== 'allowed') throw new PublishError('Sign in to forward a message.', 401);
    const body: unknown = await request.json().catch(() => null);
    if (!body || typeof body !== 'object' || Array.isArray(body)) throw new PublishError('Invalid request body.', 400);
    const { sourceChat, sourceMessage, destinationChat, requestId } = body as Record<string, unknown>;
    const from = id(sourceChat);
    const to = id(destinationChat);
    if (from === to) throw new PublishError('Choose another conversation.', 400);
    const sent = await forwardChatMessage({
      user: access.client, actor: access.user.id, sourceChat: from, sourceMessage: id(sourceMessage), destinationChat: to, requestId: id(requestId),
    });
    return NextResponse.json({ id: sent }, { headers });
  } catch (error) {
    const failure = error instanceof PublishError ? error : new PublishError('Could not forward the message. Try again.', 500);
    return NextResponse.json({ message: failure.message }, { status: failure.status, headers });
  }
}
