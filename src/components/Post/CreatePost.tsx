'use client';

import { useEffect, useRef, useState } from 'react';
import { useAuthStore } from '@/store/useAuthStore';
import { createPost } from '@/lib/postService';
import { moderateContent } from '@/lib/moderation';
import { MAX_UPLOAD_BYTES, fileKind, uploadFile } from '@/lib/storage';
import { toast } from '@/store/useToast';
import { Avatar } from '@/components/ui/Avatar';
import { Icon } from '@/components/ui/Icon';
import { SafetyDialog } from '@/components/ui/Dialog';

export default function CreatePost({ onPublished }: { onPublished?: () => void }) {
  const user = useAuthStore((state) => state.user);
  const [caption, setCaption] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [reasons, setReasons] = useState<string[] | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!file || fileKind(file.type) !== 'image') {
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
    if (!selected.type.startsWith('image/') && selected.size > MAX_UPLOAD_BYTES) {
      toast.error('Videos and files must be 100 MB or smaller.');
      return;
    }
    setFile(selected);
  };

  const publish = async () => {
    if (busy) return;
    const text = caption.trim();
    if (!text && !file) {
      toast.error('Write a caption or attach something first.');
      return;
    }
    if (file && fileKind(file.type) !== 'image' && !text) {
      toast.error('Add a caption so the AI can check this attachment.');
      return;
    }

    setBusy(true);
    setReasons(null);
    try {
      const verdict = await moderateContent({ text, file });
      if (verdict.flagged) {
        setReasons(verdict.reasons.length ? verdict.reasons : ['This content breaks the community rules.']);
        return;
      }

      let fileUrl: string | null = null;
      let fileType: string | null = null;
      if (file) {
        const uploaded = await uploadFile('posts', file);
        fileUrl = uploaded.url;
        fileType = uploaded.type;
      }

      await createPost({ user, caption: text, fileUrl, fileType });
      setCaption('');
      setFile(null);
      toast.success('Post published.');
      onPublished?.();
    } catch (publishError) {
      console.error(publishError);
      toast.error(publishError instanceof Error ? publishError.message : 'Could not publish that post.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="compose-card">
      <div className="compose-top">
        <Avatar name={user.name} size={38} />
        <textarea
          value={caption}
          onChange={(event) => setCaption(event.target.value)}
          placeholder="Write a caption…"
          aria-label="Post caption"
          disabled={busy}
        />
      </div>

      {preview ? (
        <div className="compose-preview">
          <img src={preview} alt="Selected attachment" />
        </div>
      ) : null}

      {file ? (
        <div className="composer-file" style={{ margin: '0 0 10px' }}>
          <Icon name="paperclip" size={13} />
          <span className="composer-file-name">{file.name}</span>
          <button
            type="button"
            className="icon-btn"
            style={{ width: 24, height: 24 }}
            onClick={() => setFile(null)}
            aria-label="Remove attachment"
          >
            <Icon name="x" size={13} />
          </button>
        </div>
      ) : null}

      <div className="compose-bottom">
        <button
          type="button"
          className="icon-btn"
          onClick={() => fileInputRef.current?.click()}
          aria-label="Attach a file"
          disabled={busy}
        >
          <Icon name="paperclip" size={18} />
        </button>
        <span className="hint">{caption.length}/2000</span>
        <span className="spacer" />
        <button type="button" className="btn btn-primary" onClick={publish} disabled={busy}>
          {busy ? (
            <>
              <span className="spinner" /> Checking…
            </>
          ) : (
            'Publish'
          )}
        </button>
      </div>

      <input
        ref={fileInputRef}
        type="file"
        hidden
        accept="image/*,video/*,audio/*,.pdf,.doc,.docx,.txt"
        onChange={pickFile}
      />

      {reasons ? (
        <SafetyDialog reasons={reasons} onClose={() => setReasons(null)} actionLabel="Edit post" />
      ) : null}
    </div>
  );
}
