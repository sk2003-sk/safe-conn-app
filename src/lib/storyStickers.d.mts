import type { StorySticker } from '@/types';

export const MAX_STORY_STICKERS: number;
export const MAX_STORY_STICKER_LENGTH: number;
export function normalizeStoryStickers(value: unknown): StorySticker[] | null;
export function storyStickersModerationText(stickers: StorySticker[]): string;
