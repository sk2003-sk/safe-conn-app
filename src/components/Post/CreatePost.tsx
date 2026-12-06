'use client';

import { useRef, useState } from 'react';
import { useAuthStore } from '@/store/useAuthStore';
import { createPost } from '@/lib/postService';
import { moderateContentWithEvidence } from '@/lib/moderation';
import { fileKind, prepareSocialMedia, uploadFile, validateSocialMediaSize, withMediaType } from '@/lib/storage';
import { SelectedMedia } from '@/components/media/SelectedMedia';
import { toast } from '@/store/useToast';
import { Avatar } from '@/components/ui/Avatar';
import { Icon } from '@/components/ui/Icon';
import { SafetyDialog } from '@/components/ui/Dialog';
import VideoTrimEditor from '@/components/Post/VideoTrimEditor';

export default function CreatePost({ onPublished }: { onPublished?: () => void }) {
  const user = useAuthStore((state) => state.user);
  const [caption, setCaption] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [editingVideo, setEditingVideo] = useState(false);
  const [reasons, setReasons] = useState<string[] | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  if (!user) return null;

  const pickFile = (event: React.ChangeEvent<HTMLInputElement>) => {
    const candidate = event.target.files?.[0];
    event.target.value = '';
    if (!candidate) return;
    const selected = withMediaType(candidate);
    const sizeError = validateSocialMediaSize(selected);
    if (sizeError) {
      toast.error(sizeError);
      return;
    }
    setFile(selected);
  };

  const publish = async () => {
    if (busy || editingVideo) return;
    const text = caption.trim();
    if (!text && !file) {
      toast.error('Write a caption or attach something first.');
      return;
    }
    if (file && !['image', 'video'].includes(fileKind(file.type)) && !text) {
      toast.error('Add a caption so the AI can check this attachment.');
      return;
    }

    setBusy(true);
    setReasons(null);
    try {
      const media = file ? await prepareSocialMedia(file) : null;
      const { check: verdict, images } = await moderateContentWithEvidence({ text, file: media, checkVideo: true });
      if (verdict.flagged) {
        setReasons(verdict.reasons.length ? verdict.reasons : ['This content breaks the community rules.']);
        return;
      }

      let fileUrl: string | null = null;
      let fileType: string | null = null;
      if (media) {
        const uploaded = await uploadFile('posts', media);
        fileUrl = uploaded.url;
        fileType = uploaded.type;
      }

      await createPost({ caption: text, fileUrl, fileType,
        moderationImages: media?.type.startsWith('video/') ? images : [] });
      setCaption('');
      setFile(null);
      toast.success('Post published.');
      onPublished?.();
    } catch (publishError) {
      console.error(publishError);
      const failure = publishError as Error & { flagged?: boolean; reasons?: string[] };
      if (failure instanceof Error && failure.flagged) {
        setReasons(failure.reasons?.length ? failure.reasons : ['This content breaks the community rules.']);
        return;
      }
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
          disabled={busy || editingVideo}
        />
      </div>

      {file && fileKind(file.type) === 'image' ? (
        <SelectedMedia file={file} className="compose-preview" />
      ) : null}
      {file && fileKind(file.type) === 'video' ? (
        <VideoTrimEditor file={file} disabled={busy} onFileChange={setFile} onWorkingChange={setEditingVideo} />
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
            disabled={busy || editingVideo}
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
          aria-label="Attach a photo, video, or file"
          disabled={busy || editingVideo}
        >
          <Icon name="paperclip" size={18} />
        </button>
        <span className="hint">{caption.length}/2000</span>
        <span className="spacer" />
        <button type="button" className="btn btn-primary" onClick={publish} disabled={busy || editingVideo}>
          {busy || editingVideo ? (
            <>
              <span className="spinner" /> {editingVideo ? 'Trimming video…' : 'Checking…'}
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
        accept="image/*,video/*,audio/*,.heic,.heif,.mp4,.mov,.webm,.m4v,.pdf,.doc,.docx,.txt"
        onChange={pickFile}
        disabled={busy || editingVideo}
      />

      {reasons ? (
        <SafetyDialog reasons={reasons} onClose={() => setReasons(null)} actionLabel="Edit post" />
      ) : null}
    </div>
  );
}
