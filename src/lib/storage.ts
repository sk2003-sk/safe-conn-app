import { STORY_MEDIA_BUCKET, STORY_MEDIA_PREFIX } from './storyMedia';
import { supabase } from './supabase';
import type { FileKind } from '@/types';

export const MAX_FILE_BYTES = 50 * 1024 * 1024;
export const MAX_FILE_LABEL = '50 MB';
export const MAX_UPLOAD_BYTES = 100 * 1024 * 1024;
export const MAX_UPLOAD_LABEL = '100 MB';
export const MAX_MODERATION_IMAGE_BYTES = 3 * 1024 * 1024;

const CLOUDINARY_CLOUD = process.env.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME;
const CLOUDINARY_PRESET = process.env.NEXT_PUBLIC_CLOUDINARY_UPLOAD_PRESET;

const COMPRESS_ABOVE_BYTES = 1.5 * 1024 * 1024;
const MAX_IMAGE_DIMENSION = 2048;
const TARGET_IMAGE_BYTES = 4 * 1024 * 1024;
const IMAGE_QUALITY = 0.82;
const FALLBACK_QUALITY = 0.7;
const BUCKET = 'media';
const CHAT_MEDIA_BUCKET = 'chat-media';

export function isPhoto(file: File) {
  return file.type.startsWith('image/') && file.type !== 'image/gif' && file.type !== 'image/svg+xml';
}

export function fileKind(mime: string): FileKind {
  if (mime.startsWith('image/')) return 'image';
  if (mime.startsWith('video/')) return 'video';
  if (mime.startsWith('audio/')) return 'audio';
  if (
    mime === 'application/pdf' ||
    mime.includes('msword') ||
    mime.includes('officedocument') ||
    mime.includes('spreadsheet') ||
    mime.includes('excel') ||
    mime.startsWith('text/')
  ) {
    return 'document';
  }
  return 'unknown';
}

const MEDIA_TYPES: Record<string, string> = {
  jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp',
  gif: 'image/gif', heic: 'image/heic', heif: 'image/heif', avif: 'image/avif',
  mp4: 'video/mp4', m4v: 'video/mp4', mov: 'video/quicktime', webm: 'video/webm',
};

export function withMediaType(file: File): File {
  if (file.type && file.type !== 'application/octet-stream' && file.type !== 'application/mp4') return file;
  const extension = file.name.split('.').pop()?.toLowerCase() ?? '';
  const type = MEDIA_TYPES[extension];
  return type ? new File([file], file.name, { type, lastModified: file.lastModified }) : file;
}

export function validateSocialMediaSize(file: File, allowCloudinary = true): string | null {
  if (file.size === 0) return 'This file is empty. Choose a different file.';
  if (isPhoto(file)) return null;
  const cloudinaryVideo = allowCloudinary && fileKind(file.type) === 'video' && CLOUDINARY_CLOUD && CLOUDINARY_PRESET;
  const limit = cloudinaryVideo ? MAX_UPLOAD_BYTES : MAX_FILE_BYTES;
  return file.size > limit ? `Choose a file under ${cloudinaryVideo ? MAX_UPLOAD_LABEL : MAX_FILE_LABEL}.` : null;
}

export async function prepareSocialMedia(file: File): Promise<File> {
  if (!isPhoto(file) || ['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) return file;
  let decoded: Decoded;
  try {
    decoded = await decode(file);
  } catch {
    throw new Error('This browser cannot open that photo. Export it as JPEG, PNG, or WebP and try again.');
  }
  try {
    const blob = await encode(decoded, MAX_IMAGE_DIMENSION, IMAGE_QUALITY);
    if (!blob) throw new Error('This browser could not convert the photo. Try a JPEG, PNG, or WebP image.');
    const extension = blob.type === 'image/webp' ? 'webp' : 'png';
    return new File([blob], file.name.replace(/\.[^.]+$/, '') + '.' + extension, { type: blob.type });
  } finally {
    decoded.close();
  }
}

function safeName(name: string) {
  return name.replace(/[^\w.-]+/g, '_').slice(-80);
}

type Decoded = { width: number; height: number; draw: CanvasImageSource; close: () => void };

async function decode(file: File): Promise<Decoded> {
  try {
    const bitmap = await createImageBitmap(file);
    return { width: bitmap.width, height: bitmap.height, draw: bitmap, close: () => bitmap.close() };
  } catch {
    // createImageBitmap rejects HEIC on some browsers; <img> handles it where the OS does.
    const url = URL.createObjectURL(file);
    try {
      const image = await new Promise<HTMLImageElement>((resolve, reject) => {
        const element = new Image();
        element.onload = () => resolve(element);
        element.onerror = () => reject(new Error('Could not read that photo.'));
        element.src = url;
      });
      return {
        width: image.naturalWidth,
        height: image.naturalHeight,
        draw: image,
        close: () => URL.revokeObjectURL(url),
      };
    } catch (error) {
      URL.revokeObjectURL(url);
      throw error;
    }
  }
}

async function encode(source: Decoded, maxDimension: number, quality: number) {
  const scale = Math.min(1, maxDimension / Math.max(source.width, source.height));
  const width = Math.max(1, Math.round(source.width * scale));
  const height = Math.max(1, Math.round(source.height * scale));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d');
  if (!context) return null;
  context.drawImage(source.draw, 0, 0, width, height);
  return new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/webp', quality));
}

async function shrinkImage(file: File, maxBytes = TARGET_IMAGE_BYTES): Promise<File> {
  if (!isPhoto(file)) return file;
  if (file.size <= COMPRESS_ABOVE_BYTES) return file;

  // Undecodable here means the upload keeps the original; Supabase still takes it if it fits.
  let source: Decoded;
  try {
    source = await decode(file);
  } catch {
    return file;
  }

  try {
    let best: Blob | null = null;
    for (const dimension of [MAX_IMAGE_DIMENSION, 1600, 1280]) {
      for (const quality of [IMAGE_QUALITY, FALLBACK_QUALITY]) {
        const blob = await encode(source, dimension, quality);
        if (!blob) continue;
        if (!best || blob.size < best.size) best = blob;
        if (blob.size <= maxBytes) break;
      }
      if (best && best.size <= maxBytes) break;
    }
    if (!best || best.size >= file.size) return file;
    const extension = best.type === 'image/webp' ? 'webp' : 'png';
    const name = file.name.replace(/\.[^.]+$/, '') + '.' + extension;
    return new File([best], name, { type: best.type });
  } finally {
    source.close();
  }
}

async function uploadToCloudinary(file: File) {
  if (!CLOUDINARY_CLOUD || !CLOUDINARY_PRESET) {
    throw new Error(
      `Videos over ${MAX_FILE_LABEL} need Cloudinary. Add NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME and NEXT_PUBLIC_CLOUDINARY_UPLOAD_PRESET to .env.local.`,
    );
  }

  const body = new FormData();
  body.append('file', file);
  body.append('upload_preset', CLOUDINARY_PRESET);

  const response = await fetch(`https://api.cloudinary.com/v1_1/${CLOUDINARY_CLOUD}/auto/upload`, {
    method: 'POST',
    body,
  });
  const payload = (await response.json().catch(() => null)) as
    | { secure_url?: string; error?: { message?: string } }
    | null;

  if (!response.ok || !payload?.secure_url) {
    const reason = payload?.error?.message || `Upload failed (${response.status}).`;
    if (/file size too large|max/i.test(reason)) {
      throw new Error(`Videos and files must be ${MAX_UPLOAD_LABEL} or smaller.`);
    }
    throw new Error(`Could not upload that file. ${reason}`);
  }

  return { url: payload.secure_url, type: fileKind(file.type) };
}

export async function uploadFile(folder: string, file: File) {
  const bucket = folder === 'stories' ? STORY_MEDIA_BUCKET
    : folder.startsWith('chats/') ? CHAT_MEDIA_BUCKET : BUCKET;
  if (!isPhoto(file) && file.size > MAX_UPLOAD_BYTES) {
    throw new Error(`Videos and files must be ${MAX_UPLOAD_LABEL} or smaller.`);
  }

  const prepared = await shrinkImage(file);
  if ((folder === 'posts' || folder === 'stories') && fileKind(prepared.type) === 'image'
    && prepared.size > 6 * 1024 * 1024) {
    throw new Error('Photos must be 6 MB or smaller after compression so the server can safety check them.');
  }
  if (prepared.size > MAX_FILE_BYTES) {
    if (isPhoto(prepared)) {
      throw new Error('That photo is too large to compress. Try a smaller version.');
    }
    if (bucket === CHAT_MEDIA_BUCKET) {
      throw new Error(`Private chat attachments must be ${MAX_FILE_LABEL} or smaller.`);
    }
    if (bucket === STORY_MEDIA_BUCKET) throw new Error(`Story videos must be ${MAX_FILE_LABEL} or smaller.`);
    return uploadToCloudinary(prepared);
  }
  const { data: sessionData } = await supabase.auth.getUser();
  const uid = sessionData.user?.id;
  if (!uid) throw new Error('Sign in again to upload files.');

  const path = `${uid}/${folder}/${Date.now()}-${safeName(prepared.name)}`;

  const { error } = await supabase.storage.from(bucket).upload(path, prepared, {
    contentType: prepared.type,
    upsert: false,
  });

  if (error) {
    const message = (error.message || '').toLowerCase();
    if (message.includes('payload too large') || message.includes('maximum allowed size')) {
      throw new Error(`Files must be ${MAX_FILE_LABEL} or smaller.`);
    }
    if (message.includes('row-level security') || message.includes('unauthorized')) {
      if (bucket === CHAT_MEDIA_BUCKET) {
        throw new Error('You need access to this conversation to attach files.');
      }
      throw new Error('You can only upload files while signed in.');
    }
    if (message.includes('quota') || message.includes('exceeded')) {
      throw new Error('Uploads are paused because the storage allowance is used up.');
    }
    throw new Error(`Could not upload that file. ${error.message}`);
  }

  if (bucket === CHAT_MEDIA_BUCKET) return { url: path, type: fileKind(prepared.type) };
  if (bucket === STORY_MEDIA_BUCKET) return { url: STORY_MEDIA_PREFIX + path, type: fileKind(prepared.type) };

  const { data } = supabase.storage.from(BUCKET).getPublicUrl(path);
  return { url: data.publicUrl, type: fileKind(prepared.type) };
}

export async function createChatAttachmentUrl(path: string) {
  const { data, error } = await supabase.storage
    .from(CHAT_MEDIA_BUCKET)
    .createSignedUrl(path, 60 * 60);
  if (error || !data) throw new Error(error?.message || 'Could not open that attachment.');
  return data.signedUrl;
}

export async function readImageAsDataUrl(file: File): Promise<string | undefined> {
  if (!file.type.startsWith('image/') || file.type === 'image/svg+xml') {
    return undefined;
  }
  const prepared = await shrinkImage(file, MAX_MODERATION_IMAGE_BYTES);
  if (prepared.size > MAX_MODERATION_IMAGE_BYTES) return undefined;

  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : undefined);
    reader.onerror = () => reject(new Error('Could not read that image.'));
    reader.readAsDataURL(prepared);
  });
}

export function relativeTime(iso: string) {
  const then = new Date(iso).getTime();
  if (Number.isNaN(then)) return '';
  const seconds = Math.round((Date.now() - then) / 1000);
  if (seconds < 60) return 'now';
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes}m`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours}h`;
  const days = Math.round(hours / 24);
  if (days < 7) return `${days}d`;
  return new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

export function clockTime(iso: string) {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
}
