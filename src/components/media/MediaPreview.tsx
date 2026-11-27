'use client';

import { Icon } from '@/components/ui/Icon';

export function MediaPreview({ url, kind }: { url: string; kind?: string | null }) {
  if (!url) return null;

  if (kind === 'image') {
    return <img src={url} alt="Shared attachment" loading="lazy" />;
  }

  if (kind === 'video') {
    return <video src={url} controls preload="metadata" />;
  }

  if (kind === 'audio') {
    return <audio src={url} controls preload="metadata" />;
  }

  return (
    <a className="file-chip" href={url} target="_blank" rel="noreferrer">
      <Icon name="paperclip" size={13} />
      Open attachment
    </a>
  );
}
