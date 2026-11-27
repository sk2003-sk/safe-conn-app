'use client';

import { useEffect, useRef, useState } from 'react';
import { useAuthStore } from '@/store/useAuthStore';
import { createStory } from '@/lib/storyService';
import { moderateContent } from '@/lib/moderation';
import { uploadFile } from '@/lib/storage';
import { toast } from '@/store/useToast';
import { Icon } from '@/components/ui/Icon';
import { SafetyDialog } from '@/components/ui/Dialog';

export default function CreateStory({ onPublished }: { onPublished?: () => void }) {
  const user = useAuthStore((state) => state.user);
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [reasons, setReasons] = useState<string[] | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!file) {
      setPreview(null);
      return;
    }
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  if (!user) return null;

  const pickFile = (event: React.ChangeEvent<HTMLInputElement>) => {
    const selected = event.target.files?.[0] || null;
    event.target.value = '';
    if (!selected) return;
    if (!selected.type.startsWith('image/')) {
      toast.error('Stories support images only so every story can be AI-screened.');
      return;
    }
    setFile(selected);
  };

  const publish = async () => {
    if (!file || busy) return;

    setBusy(true);
    setReasons(null);
    try {
      const verdict = await moderateContent({ file });
      if (verdict.flagged) {
        setReasons(verdict.reasons.length ? verdict.reasons : ['This image breaks the community rules.']);
        return;
      }

      const uploaded = await uploadFile('stories', file);
      await createStory({
        userId: user.uid,
        userName: user.name,
        fileUrl: uploaded.url,
        fileType: uploaded.type,
      });
      setFile(null);
      toast.success('Story published for 24 hours.');
      onPublished?.();
    } catch (storyError) {
      console.error(storyError);
      toast.error(storyError instanceof Error ? storyError.message : 'Could not publish that story.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="card">
      <h2 className="card-title">Add a story</h2>
      <p className="hint" style={{ marginTop: -6, marginBottom: 12 }}>
        Images only. Every story is checked by AI and disappears after 24 hours.
      </p>

      {preview ? (
        <div className="story-preview">
          <img src={preview} alt="Selected story" />
        </div>
      ) : null}

      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
        <button
          type="button"
          className="btn btn-ghost"
          onClick={() => fileInputRef.current?.click()}
          disabled={busy}
        >
          <Icon name="image" size={16} />
          {file ? 'Choose a different image' : 'Choose image'}
        </button>

        {file ? (
          <span className="composer-file" style={{ margin: 0 }}>
            <Icon name="paperclip" size={13} />
            <span className="composer-file-name">{file.name}</span>
            <button
              type="button"
              className="icon-btn"
              style={{ width: 24, height: 24 }}
              onClick={() => setFile(null)}
              aria-label="Remove image"
            >
              <Icon name="x" size={13} />
            </button>
          </span>
        ) : null}

        <span style={{ flex: 1 }} />

        <button type="button" className="btn btn-primary" onClick={publish} disabled={!file || busy}>
          {busy ? (
            <>
              <span className="spinner" /> Checking…
            </>
          ) : (
            'Publish story'
          )}
        </button>
      </div>

      <input ref={fileInputRef} type="file" hidden accept="image/*" onChange={pickFile} />

      {reasons ? (
        <SafetyDialog reasons={reasons} onClose={() => setReasons(null)} actionLabel="Choose another image" />
      ) : null}
    </div>
  );
}
