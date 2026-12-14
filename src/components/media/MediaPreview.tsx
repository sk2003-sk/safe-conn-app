'use client';

import { LoadingSkeleton } from '@/components/ui/LoadingSkeleton';
import { useEffect, useState } from 'react';
import { createChatAttachmentUrl } from '@/lib/storage';
import { Icon } from '@/components/ui/Icon';

export function PrivateMediaPreview({ path, kind }: { path: string; kind?: string | null }) {
  const [url, setUrl] = useState('');
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let active = true;
    void createChatAttachmentUrl(path)
      .then((signedUrl) => {
        if (active) setUrl(signedUrl);
      })
      .catch(() => {
        if (active) setFailed(true);
      });
    return () => {
      active = false;
    };
  }, [path]);

  if (failed) return <span className="hint">Attachment unavailable.</span>;
  if (!url) return <LoadingSkeleton kind="media" label="Loading attachment" className="skeleton-inline" />;
  return <MediaPreview url={url} kind={kind} />;
}

export function MediaPreview({ url, kind }: { url: string; kind?: string | null }) {
  if (!url) return null;

  if (kind === 'image') {
    return <img src={url} alt="Shared attachment" loading="lazy" />;
  }

  if (kind === 'video') {
    return <video src={url} controls preload="none" />;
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
