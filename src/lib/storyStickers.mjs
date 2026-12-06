export const MAX_STORY_STICKERS = 8;
export const MAX_STORY_STICKER_LENGTH = 120;

export function normalizeStoryStickers(value) {
  if (value == null) return [];
  if (!Array.isArray(value) || value.length > MAX_STORY_STICKERS) return null;
  const stickers = [];
  for (const item of value) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) return null;
    const x = Number(item.x);
    const y = Number(item.y);
    if (!Number.isFinite(x) || !Number.isFinite(y) || x < 0 || x > 100 || y < 0 || y > 100) return null;
    if (item.type === 'poll') {
      if (typeof item.question !== 'string' || !Array.isArray(item.options)
        || item.options.length < 2 || item.options.length > 4
        || item.options.some((option) => typeof option !== 'string' || !option.trim() || option.trim().length > 40)) return null;
      const question = item.question.trim();
      const options = item.options.map((option) => option.trim());
      if (!question || question.length > MAX_STORY_STICKER_LENGTH
        || new Set(options.map((option) => option.toLocaleLowerCase())).size !== options.length) return null;
      stickers.push({ type: 'poll', question, options, x, y });
      continue;
    }
    if (item.type === 'location') {
      if (typeof item.location !== 'string') return null;
      const location = item.location.trim();
      if (!location || location.length > 120) return null;
      stickers.push({ type: 'location', location, x, y });
      continue;
    }
    if (item.type === 'music') {
      if (typeof item.title !== 'string' || typeof item.artist !== 'string') return null;
      const title = item.title.trim();
      const artist = item.artist.trim();
      if (!title || !artist || title.length > 120 || artist.length > 120) return null;
      stickers.push({ type: 'music', title, artist, x, y });
      continue;
    }
    if (item.type != null && item.type !== 'text') return null;
    if (typeof item.text !== 'string') return null;
    const text = item.text.trim();
    if (!text || text.length > MAX_STORY_STICKER_LENGTH) return null;
    stickers.push({ type: 'text', text, x, y });
  }
  return stickers;
}

export function storyStickersModerationText(stickers) {
  return stickers.flatMap((sticker) => {
    if (sticker.type === 'poll') return [sticker.question, ...sticker.options];
    if (sticker.type === 'location') return [sticker.location];
    if (sticker.type === 'music') return [sticker.title, sticker.artist];
    return [sticker.text];
  }).join('\n');
}
