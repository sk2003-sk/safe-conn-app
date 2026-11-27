import { readImageAsDataUrl } from './storage';
import type { SafetyCheck } from '@/types';

export async function moderateContent(input: {
  text?: string;
  file?: File | null;
}): Promise<SafetyCheck> {
  const text = input.text?.trim() || '';
  const imageDataUrl = input.file ? await readImageAsDataUrl(input.file) : undefined;

  if (!text && !imageDataUrl) {
    // Non-image attachment with no message: nothing the AI can inspect.
    return { flagged: false, reasons: [] };
  }

  const response = await fetch('/api/moderation', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ text, imageDataUrl }),
  });

  const data = await response.json().catch(() => null);
  if (!response.ok) {
    throw new Error(data?.message || 'The AI safety check is unavailable right now. Try again.');
  }

  return {
    flagged: Boolean(data?.flagged),
    reasons: Array.isArray(data?.reasons) ? data.reasons : [],
  };
}
