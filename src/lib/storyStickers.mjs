export const MAX_STORY_STICKERS = 8;
export const MAX_STORY_STICKER_LENGTH = 120;

export function normalizeStoryStickers(value) {
  if (value == null) return [];
  if (!Array.isArray(value) || value.length > MAX_STORY_STICKERS) return null;
  const stickers = [];
  for (const item of value) {
    if (!item || typeof item !== 'object' || Array.isArray(item) || typeof item.text !== 'string') return null;
    const text = item.text.trim();
    if (!text || text.length > MAX_STORY_STICKER_LENGTH) return null;
    const x = Number(item.x);
    const y = Number(item.y);
    if (!Number.isFinite(x) || !Number.isFinite(y) || x < 0 || x > 100 || y < 0 || y > 100) return null;
    stickers.push({ text, x, y });
  }
  return stickers;
}
