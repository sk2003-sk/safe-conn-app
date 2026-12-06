import { readImageAsDataUrl } from './storage';
import { sampleVideoFrames } from './videoFrames';
import { supabase } from './supabase';
import type { SafetyCheck } from '@/types';

export async function moderateContentWithEvidence(input: {
  text?: string;
  file?: File | null;
  checkVideo?: boolean;
}): Promise<{ check: SafetyCheck; images: string[] }> {
  const text = input.text?.trim() || '';
  const imageFile = input.file?.type.startsWith('image/') ? input.file : null;
  const imageDataUrl = imageFile ? await readImageAsDataUrl(imageFile) : undefined;
  if (imageFile && !imageDataUrl) {
    throw new Error('This image could not be prepared for the AI safety check. Try a JPEG, PNG, or WebP image.');
  }

  const video = input.checkVideo && input.file?.type.startsWith('video/') ? input.file : null;
  if (!text && !imageDataUrl && !video) return { check: { flagged: false, reasons: [] }, images: [] };

  const { data: sessionData } = await supabase.auth.getSession();
  const accessToken = sessionData.session?.access_token;
  if (!accessToken) throw new Error('Sign in again to run the safety check.');

  const images = video ? await sampleVideoFrames(video) : imageDataUrl ? [imageDataUrl] : [];
  const checks = images.length ? images : [undefined];
  const results = await Promise.all(checks.map(async (frame, index) => {
    const response = await fetch('/api/moderation', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${accessToken}`,
      },
      body: JSON.stringify({ text: index === 0 ? text : '', imageDataUrl: frame }),
    });
    const data = await response.json().catch(() => null);
    if (!response.ok) {
      throw new Error(data?.message || 'The AI safety check is unavailable right now. Try again.');
    }
    return {
      flagged: Boolean(data?.flagged),
      reasons: Array.isArray(data?.reasons) ? data.reasons as string[] : [],
    };
  }));

  return { check: {
    flagged: results.some((result) => result.flagged),
    reasons: [...new Set(results.flatMap((result) => result.reasons))],
  }, images };
}

export async function moderateContent(input: Parameters<typeof moderateContentWithEvidence>[0]): Promise<SafetyCheck> {
  return (await moderateContentWithEvidence(input)).check;
}
