import { NextRequest, NextResponse } from 'next/server';
import { bearerAccess } from '@/lib/serverAuth';
import { moderateForPublish, PublishError, updateMessageText } from '@/lib/serverPublish';
import { unsendChatMessage } from '@/lib/serverChat';

export const runtime = 'nodejs';

const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const timestamp = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,6})?(?:Z|[+-]\d{2}:\d{2})$/;
const headers = { 'Cache-Control': 'no-store' };

export async function PATCH(request: NextRequest) {
  try {
    const token = request.headers.get('authorization')?.match(/^Bearer\s+(.+)$/i)?.[1]?.trim() ?? null;
    const access = await bearerAccess(token);
    if (access.status === 'challenge') throw new PublishError('Verify your authenticator before editing a message.', 403);
    if (access.status !== 'allowed') throw new PublishError('Sign in to edit a message.', 401);

    const body: unknown = await request.json().catch(() => null);
    if (!body || typeof body !== 'object' || Array.isArray(body)) throw new PublishError('Invalid request body.', 400);
    const { chatId, messageId, text, expectedEdit } = body as Record<string, unknown>;
    if (typeof chatId !== 'string' || typeof messageId !== 'string' || !uuid.test(chatId) || !uuid.test(messageId)) {
      throw new PublishError('Choose a valid message.', 400);
    }
    if (expectedEdit !== null && (typeof expectedEdit !== 'string' || !timestamp.test(expectedEdit) || !Number.isFinite(Date.parse(expectedEdit)))) {
      throw new PublishError('Reopen the message to edit it again.', 400);
    }
    const replacement = typeof text === 'string' ? text.trim() : '';
    if (!replacement || replacement.length > 4000) throw new PublishError('Enter between 1 and 4,000 characters.', 400);

    const verdict = await moderateForPublish(replacement, []);
    if (verdict.flagged) throw new PublishError('This edit may break the community rules.', 422, true, verdict.reasons);

    const edit = await updateMessageText({ chatId, messageId, userId: access.user.id, expectedEdit, text: replacement });
    return NextResponse.json(edit, { headers });
  } catch (error) {
    const failure = error instanceof PublishError ? error : new PublishError('Could not save the edit. Try again.', 500);
    return NextResponse.json({ message: failure.message }, { status: failure.status, headers });
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const token = request.headers.get('authorization')?.match(/^Bearer\s+(.+)$/i)?.[1]?.trim() ?? null;
    const access = await bearerAccess(token);
    if (access.status === 'challenge') throw new PublishError('Verify your authenticator before unsending a message.', 403);
    if (access.status !== 'allowed') throw new PublishError('Sign in to unsend a message.', 401);

    const body: unknown = await request.json().catch(() => null);
    if (!body || typeof body !== 'object' || Array.isArray(body)) throw new PublishError('Invalid request body.', 400);
    const { chatId, messageId } = body as Record<string, unknown>;
    if (typeof chatId !== 'string' || typeof messageId !== 'string' || !uuid.test(chatId) || !uuid.test(messageId)) {
      throw new PublishError('Choose a valid message.', 400);
    }
    const result = await unsendChatMessage(access.user.id, chatId.toLowerCase(), messageId.toLowerCase());
    return NextResponse.json(result, { headers });
  } catch (error) {
    const failure = error instanceof PublishError ? error : new PublishError('Could not unsend the message. Try again.', 500);
    return NextResponse.json({ message: failure.message }, { status: failure.status, headers });
  }
}
