import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import OpenAI from 'openai';
import { localModeration } from '@/lib/moderationFallback';

const CATEGORY_LABELS: Record<string, string> = {
  harassment: 'Harassment',
  'harassment/threatening': 'Threatening harassment',
  hate: 'Hate speech',
  'hate/threatening': 'Hateful threats',
  illicit: 'Illegal activity',
  'illicit/violent': 'Violent illegal activity',
  'self-harm': 'Self-harm',
  'self-harm/intent': 'Self-harm intent',
  'self-harm/instructions': 'Self-harm instructions',
  sexual: 'Sexual content',
  'sexual/minors': 'Sexual content involving minors',
  violence: 'Violence',
  'violence/graphic': 'Graphic violence',
};

const MAX_TEXT = 4000;
const MAX_IMAGE_CHARS = 8 * 1024 * 1024;

const supabaseAuth =
  process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY
    ? createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, {
        auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
      })
    : null;

async function requireUser(req: NextRequest) {
  const match = req.headers.get('authorization')?.match(/^Bearer\s+(.+)$/i);
  if (!supabaseAuth || !match) return false;

  const { data, error } = await supabaseAuth.auth.getUser(match[1].trim());
  return !error && Boolean(data.user);
}

let keyRejected = false;

function labelFor(category: string) {
  if (CATEGORY_LABELS[category]) return CATEGORY_LABELS[category];
  const cleaned = category.replace(/[/_]/g, ' ');
  return cleaned.charAt(0).toUpperCase() + cleaned.slice(1);
}

function apiKey() {
  return process.env.OPENAI_API_KEY || '';
}

export async function POST(req: NextRequest) {
  if (!(await requireUser(req))) {
    return NextResponse.json(
      { message: 'Sign in to use the safety check.' },
      { status: 401, headers: { 'WWW-Authenticate': 'Bearer' } },
    );
  }

  const key = apiKey();

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ message: 'Invalid request body.' }, { status: 400 });
  }
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return NextResponse.json({ message: 'Invalid request body.' }, { status: 400 });
  }

  const payload = body as { text?: unknown; imageDataUrl?: unknown };
  const text = typeof payload.text === 'string' ? payload.text.trim() : '';
  const imageDataUrl = typeof payload.imageDataUrl === 'string' ? payload.imageDataUrl : '';

  if (text.length > MAX_TEXT) {
    return NextResponse.json({ message: 'Use 4,000 characters or fewer for the safety check.' }, { status: 413 });
  }
  if (!text && !imageDataUrl) {
    return NextResponse.json({ message: 'Nothing to check.' }, { status: 400 });
  }
  if (imageDataUrl && imageDataUrl.length > MAX_IMAGE_CHARS) {
    return NextResponse.json({ message: 'That image is too large to scan. Use a file under 6 MB.' }, { status: 413 });
  }
  if (imageDataUrl && !imageDataUrl.startsWith('data:image/')) {
    return NextResponse.json({ message: 'Unsupported image payload.' }, { status: 400 });
  }

  const input: Array<{ type: 'text'; text: string } | { type: 'image_url'; image_url: { url: string } }> = [];
  if (text) input.push({ type: 'text', text });
  if (imageDataUrl) input.push({ type: 'image_url', image_url: { url: imageDataUrl } });

  if (key && !keyRejected) {
    try {
      const openai = new OpenAI({ apiKey: key });
      // omni-moderation-latest is multimodal and free of charge.
      const result = await openai.moderations.create({
        model: 'omni-moderation-latest',
        input: input as never,
      });

      const first = result.results[0];
      if (!first) throw new Error('Moderation provider returned no result.');
      const flaggedCategories = Object.entries(first.categories || {})
        .filter(([, isFlagged]) => Boolean(isFlagged))
        .map(([category]) => labelFor(category));

      return NextResponse.json({
        flagged: Boolean(first?.flagged),
        reasons: flaggedCategories,
        provider: 'openai',
      });
    } catch (error) {
      const status = (error as { status?: number }).status;
      if (status === 401 || status === 403) {
        keyRejected = true;
        console.warn('OpenAI key was rejected; using offline moderation from now on.');
      } else {
        console.warn('OpenAI moderation unavailable; using offline moderation.', error);
      }
    }
  }

  if (imageDataUrl) {
    return NextResponse.json(
      { message: 'Photo and video safety checks are unavailable right now. Please try again later.' },
      { status: 503 },
    );
  }

  const local = localModeration(text);
  return NextResponse.json({
    flagged: local.flagged,
    reasons: local.reasons,
    provider: 'local',
  });
}
