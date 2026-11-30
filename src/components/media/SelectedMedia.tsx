'use client';

import { useEffect, useState } from 'react';

export function SelectedMedia({ file, className }: { file: File; className: string }) {
  const [preview, setPreview] = useState<{ file: File; url: string } | null>(null);

  useEffect(() => {
    const url = URL.createObjectURL(file);
    setPreview({ file, url });
    return () => URL.revokeObjectURL(url);
  }, [file]);

  if (preview?.file !== file) return null;
  return (
    <div className={className}>
      {file.type.startsWith('video/') ? (
        <video src={preview.url} controls playsInline preload="metadata" aria-label="Selected video" />
      ) : (
        <img src={preview.url} alt="Selected photo" />
      )}
    </div>
  );
}
