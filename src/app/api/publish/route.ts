import { NextRequest, NextResponse } from 'next/server';
import {
  authenticatePublisher, moderateForPublish, publishContent, PublishError, storedImageForModeration, validatePublishMedia,
  publishBroadcastMessage,
} from '@/lib/serverPublish';
import { normalizeStoryStickers, storyStickersModerationText } from '@/lib/storyStickers.mjs';
import { normalizeNoteText } from '@/lib/noteContent.mjs';

export const runtime = 'nodejs';

export async function POST(request: NextRequest) {
  try {
    const token = request.headers.get('authorization')?.match(/^Bearer\s+(.+)$/i)?.[1]?.trim() ?? null;
    const user = await authenticatePublisher(token);
    let payload: unknown;
    try { payload = await request.json(); } catch { throw new PublishError('Invalid request body.', 400); }
    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) throw new PublishError('Invalid request body.', 400);

    const body = payload as Record<string, unknown>;
    if (body.kind === 'broadcast') {
      const channelId = typeof body.channelId === 'string' ? body.channelId : '';
      const text = typeof body.text === 'string' ? body.text.trim() : '';
      if (!/^[a-f0-9-]{36}$/i.test(channelId)) throw new PublishError('Select a valid channel.', 400);
      if (!text || text.length > 2000) throw new PublishError('Channel updates must contain between 1 and 2,000 characters.', 400);
      if (body.fileUrl != null || body.fileType != null || body.moderationImages != null) {
        throw new PublishError('Channel updates can only contain text.', 400);
      }
      const verdict = await moderateForPublish(text, []);
      if (verdict.flagged) {
        return NextResponse.json({ message: 'This content may break the community rules.', flagged: true, reasons: verdict.reasons }, { status: 422 });
      }
      const result = await publishBroadcastMessage({ channelId, userId: user.id, body: text });
      return NextResponse.json({ id: result.id }, { status: 201, headers: { 'Cache-Control': 'no-store' } });
    }
    if (body.kind === 'note') {
      const text = normalizeNoteText(body.text);
      if (!text) throw new PublishError('Notes must contain between 1 and 60 characters.', 400);
      if (body.fileUrl != null || body.fileType != null || body.moderationImages != null) {
        throw new PublishError('Notes can only contain text.', 400);
      }
      const verdict = await moderateForPublish(text, []);
      if (verdict.flagged) {
        return NextResponse.json({ message: 'This content may break the community rules.', flagged: true, reasons: verdict.reasons }, { status: 422 });
      }
      const result = await publishContent({ kind: 'note', userId: user.id, text });
      return NextResponse.json({ id: result.id }, { status: 201, headers: { 'Cache-Control': 'no-store' } });
    }
    if (body.kind !== 'post' && body.kind !== 'story') throw new PublishError('Unsupported publication type.', 400);
    const kind = body.kind;
    const stickers = kind === 'story' ? normalizeStoryStickers(body.stickers) : [];
    if (!stickers) throw new PublishError('Story text stickers are invalid. Use up to 8 stickers with 120 characters each.', 400);
    if (kind === 'post' && body.stickers != null) throw new PublishError('Text stickers can only be added to stories.', 400);
    const caption = typeof body.caption === 'string' ? body.caption.trim() : '';
    if (caption.length > 2000) throw new PublishError('Use 2,000 characters or fewer.', 413);
    if (kind === 'post' && !caption && !body.fileUrl) throw new PublishError('Write a caption or attach media first.', 400);
    const images = Array.isArray(body.moderationImages) && body.moderationImages.every((item) => typeof item === 'string')
      ? body.moderationImages as string[] : [];
    const media = validatePublishMedia({ kind, userId: user.id, fileUrl: body.fileUrl, fileType: body.fileType, images });
    if (kind === 'post' && media.fileType && !['image', 'video'].includes(media.fileType) && !caption) {
      throw new PublishError('Add a caption so the attachment can be checked.', 400);
    }
    const verifiedImages = media.fileType === 'image' && media.fileUrl
      ? [await storedImageForModeration({ kind, userId: user.id, fileUrl: media.fileUrl })]
      : images;
    const stickerText = storyStickersModerationText(stickers);
    const verdict = await moderateForPublish(kind === 'post' ? caption : stickerText, verifiedImages);
    if (verdict.flagged) {
      return NextResponse.json({ message: 'This content may break the community rules.', flagged: true, reasons: verdict.reasons }, { status: 422 });
    }

    const result = await publishContent({ kind, userId: user.id, caption: kind === 'post' ? caption : '',
      fileUrl: media.fileUrl, fileType: media.fileType,
      visibility: body.visibility === 'public' ? 'public' : 'private', stickers });
    return NextResponse.json({ id: result.id }, { status: 201, headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    const failure = error instanceof PublishError ? error : new PublishError('Could not publish right now. Try again.', 500);
    return NextResponse.json({ message: failure.message, flagged: failure.flagged, reasons: failure.reasons }, {
      status: failure.status, headers: { 'Cache-Control': 'no-store' },
    });
  }
}
