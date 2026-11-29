import { readImageAsDataUrl } from './storage';
import { supabase } from './supabase';
import type { SafetyCheck } from '@/types';

export async function moderateContent(input: {
  text?: string;
  file?: File | null;
}): Promise<SafetyCheck> {
  const text = input.text?.trim() || '';
  const imageFile = input.file?.type.startsWith('image/') ? input.file : null;
  const imageDataUrl = imageFile ? await readImageAsDataUrl(imageFile) : undefined;
  if (imageFile && !imageDataUrl) {
    throw new Error('This image could not be prepared for the AI safety check. Try a JPEG, PNG, or WebP image.');
  }

  if (!text && !imageDataUrl) {
    // Non-image attachment with no message: nothing the AI can inspect.
    return { flagged: false, reasons: [] };
  }

  const { data: sessionData } = await supabase.auth.getSession();
  const accessToken = sessionData.session?.access_token;
  if (!accessToken) throw new Error('Sign in again to run the safety check.');

  const response = await fetch('/api/moderation', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${accessToken}`,
    },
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
