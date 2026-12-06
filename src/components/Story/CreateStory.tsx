'use client';

import { useRef, useState } from 'react';
import { useAuthStore } from '@/store/useAuthStore';
import { createStory } from '@/lib/storyService';
import { moderateContentWithEvidence } from '@/lib/moderation';
import { fileKind, prepareSocialMedia, uploadFile, validateSocialMediaSize, withMediaType } from '@/lib/storage';
import { SelectedMedia } from '@/components/media/SelectedMedia';
import { toast } from '@/store/useToast';
import { Icon } from '@/components/ui/Icon';
import { SafetyDialog } from '@/components/ui/Dialog';

export default function CreateStory({ onPublished }: { onPublished?: () => void }) {
  const user = useAuthStore((state) => state.user);
  const [file, setFile] = useState<File | null>(null);
  const [stickerTexts, setStickerTexts] = useState<string[]>([]);
  const [poll, setPoll] = useState<{ question: string; options: [string, string] } | null>(null);
  const [location, setLocation] = useState<string | null>(null);
  const [music, setMusic] = useState<{ title: string; artist: string } | null>(null);
  const [visibility, setVisibility] = useState<'private' | 'public'>('private');
  const [busy, setBusy] = useState(false);
  const [reasons, setReasons] = useState<string[] | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  if (!user) return null;

  const pickFile = (event: React.ChangeEvent<HTMLInputElement>) => {
    const candidate = event.target.files?.[0];
    event.target.value = '';
    if (!candidate) return;
    const selected = withMediaType(candidate);
    if (!['image', 'video'].includes(fileKind(selected.type))) {
      toast.error('Choose a photo or video for your story.');
      return;
    }
    const sizeError = validateSocialMediaSize(selected, false);
    if (sizeError) {
      toast.error(sizeError);
      return;
    }
    setFile(selected);
  };

  const publish = async () => {
    if (!file || busy) return;

    setBusy(true);
    setReasons(null);
    try {
      const media = await prepareSocialMedia(file);
      const { check: verdict, images } = await moderateContentWithEvidence({ file: media, checkVideo: true });
      if (verdict.flagged) {
        setReasons(verdict.reasons.length ? verdict.reasons : ['This story breaks the community rules.']);
        return;
      }

      const uploaded = await uploadFile('stories', media);
      await createStory({
        visibility,
        fileUrl: uploaded.url,
        fileType: uploaded.type,
        moderationImages: media.type.startsWith('video/') ? images : [],
        stickers: [
          ...stickerTexts.map((text, index) => ({
            type: 'text' as const, text: text.trim(), x: 50, y: 44 + (index - (stickerTexts.length - 1) / 2) * 10,
          })).filter(({ text }) => text.length > 0),
          ...(poll?.question.trim() && poll.options.every((option) => option.trim())
            ? [{ type: 'poll' as const, question: poll.question.trim(), options: poll.options.map((option) => option.trim()), x: 50, y: 76 }]
            : []),
          ...(location?.trim() ? [{ type: 'location' as const, location: location.trim(), x: 50, y: 26 }] : []),
          ...(music?.title.trim() && music.artist.trim()
            ? [{ type: 'music' as const, title: music.title.trim(), artist: music.artist.trim(), x: 50, y: 58 }]
            : []),
        ],
      });
      setFile(null);
      setStickerTexts([]);
      setPoll(null);
      setLocation(null);
      setMusic(null);
      toast.success('Story published for 24 hours.');
      onPublished?.();
    } catch (storyError) {
      console.error(storyError);
      const failure = storyError as Error & { flagged?: boolean; reasons?: string[] };
      if (failure instanceof Error && failure.flagged) {
        setReasons(failure.reasons?.length ? failure.reasons : ['This story breaks the community rules.']);
        return;
      }
      toast.error(storyError instanceof Error ? storyError.message : 'Could not publish that story.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="card">
      <h2 className="card-title">Add a story</h2>
      <p className="hint" style={{ marginTop: -6, marginBottom: 12 }}>
        Share a photo or video. Stories disappear after 24 hours.
      </p>

      <label>
        Story audience
        <select className="input" value={visibility} disabled={busy}
          onChange={(event) => setVisibility(event.target.value === 'public' ? 'public' : 'private')}>
          <option value="private">Mutual followers</option>
          <option value="public">All signed-in members</option>
        </select>
      </label>

      {file ? (
        <div className="story-preview-wrap">
          <SelectedMedia file={file} className="story-preview" />
          {stickerTexts.map((text, index) => text.trim() ? (
            <span key={index} className="story-text-sticker" style={{ top: `${44 + (index - (stickerTexts.length - 1) / 2) * 10}%` }}>{text}</span>
          ) : null)}
          {poll?.question.trim() && poll.options.every((option) => option.trim()) ? (
            <div className="story-poll-preview" style={{ top: '76%' }}>
              <strong>{poll.question}</strong>
              <div>{poll.options.map((option, index) => <span key={index}>{option}</span>)}</div>
            </div>
          ) : null}
          {location?.trim() ? <span className="story-location-sticker" style={{ top: '26%' }}><Icon name="pin" size={14} />{location}</span> : null}
          {music?.title.trim() && music.artist.trim() ? (
            <span className="story-music-sticker" style={{ top: '58%' }}><Icon name="audio" size={15} />
              <span><strong>{music.title}</strong><small>{music.artist}</small></span>
            </span>
          ) : null}
        </div>
      ) : null}

      <div className="story-sticker-editor">
        <div className="story-sticker-heading">
          <strong>Text stickers</strong>
          <span className="hint">Add up to 8 stickers. Text and poll options are checked before publishing.</span>
        </div>
        {stickerTexts.map((text, index) => (
          <div className="story-sticker-row" key={index}>
            <input className="input" aria-label={`Story text sticker ${index + 1}`} placeholder="Add text to your story"
              value={text} maxLength={120} disabled={busy}
              onChange={(event) => setStickerTexts((items) => items.map((item, itemIndex) => itemIndex === index ? event.target.value : item))} />
            <button type="button" className="icon-btn" aria-label={`Remove text sticker ${index + 1}`} disabled={busy}
              onClick={() => setStickerTexts((items) => items.filter((_, itemIndex) => itemIndex !== index))}>
              <Icon name="x" size={15} />
            </button>
          </div>
        ))}
        {stickerTexts.length + Number(Boolean(poll)) + Number(Boolean(location)) + Number(Boolean(music)) < 8 ? (
          <button type="button" className="btn btn-ghost" disabled={busy}
            onClick={() => setStickerTexts((items) => [...items, ''])}>+ Add text sticker</button>
        ) : null}
        {!poll && stickerTexts.length + Number(Boolean(location)) + Number(Boolean(music)) < 8 ? (
          <button type="button" className="btn btn-ghost" disabled={busy}
            onClick={() => setPoll({ question: '', options: ['', ''] })}>+ Add poll sticker</button>
        ) : null}
        {!location && stickerTexts.length + Number(Boolean(poll)) + Number(Boolean(music)) < 8 ? (
          <button type="button" className="btn btn-ghost" disabled={busy}
            onClick={() => setLocation('')}>+ Add place sticker</button>
        ) : null}
        {poll ? (
          <div className="story-poll-editor">
            <label>Poll question
              <input className="input" aria-label="Story poll question" placeholder="Ask a question" maxLength={120} disabled={busy}
                value={poll.question} onChange={(event) => setPoll((current) => current ? { ...current, question: event.target.value } : current)} />
            </label>
            {poll.options.map((option, index) => (
              <label key={index}>Option {index + 1}
                <input className="input" aria-label={`Story poll option ${index + 1}`} placeholder={`Option ${index + 1}`} maxLength={40} disabled={busy}
                  value={option} onChange={(event) => setPoll((current) => current ? {
                    ...current, options: current.options.map((item, itemIndex) => itemIndex === index ? event.target.value : item) as [string, string],
                  } : current)} />
              </label>
            ))}
            <button type="button" className="btn btn-ghost" disabled={busy} onClick={() => setPoll(null)}>Remove poll</button>
          </div>
        ) : null}
        {location !== null ? (
          <div className="story-location-editor">
            <label>Place sticker
              <input className="input" aria-label="Story place sticker" placeholder="Type a place name" maxLength={120} disabled={busy}
                value={location} onChange={(event) => setLocation(event.target.value)} />
            </label>
            <span className="hint">Enter the place label yourself; Safe Conn does not request your device location.</span>
            <button type="button" className="btn btn-ghost" disabled={busy} onClick={() => setLocation(null)}>Remove place</button>
          </div>
        ) : null}
        {!music && stickerTexts.length + Number(Boolean(poll)) + Number(Boolean(location)) < 8 ? (
          <button type="button" className="btn btn-ghost" disabled={busy}
            onClick={() => setMusic({ title: '', artist: '' })}>+ Add music credit</button>
        ) : null}
        {music ? (
          <div className="story-music-editor">
            <label>Track title
              <input className="input" aria-label="Music track title" placeholder="Song title" maxLength={120} disabled={busy}
                value={music.title} onChange={(event) => setMusic((current) => current ? { ...current, title: event.target.value } : current)} />
            </label>
            <label>Artist
              <input className="input" aria-label="Music artist" placeholder="Artist name" maxLength={120} disabled={busy}
                value={music.artist} onChange={(event) => setMusic((current) => current ? { ...current, artist: event.target.value } : current)} />
            </label>
            <span className="hint">Displays a music credit only; it does not play or embed audio.</span>
            <button type="button" className="btn btn-ghost" disabled={busy} onClick={() => setMusic(null)}>Remove music credit</button>
          </div>
        ) : null}
      </div>

      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
        <button
          type="button"
          className="btn btn-ghost"
          onClick={() => fileInputRef.current?.click()}
          disabled={busy}
        >
          <Icon name="image" size={16} />
          {file ? 'Choose another photo or video' : 'Choose photo or video'}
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
              disabled={busy}
              aria-label="Remove media"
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

      <input ref={fileInputRef} type="file" hidden accept="image/*,video/*,.heic,.heif,.mp4,.mov,.webm,.m4v" onChange={pickFile} />

      {reasons ? (
        <SafetyDialog reasons={reasons} onClose={() => setReasons(null)} actionLabel="Choose another photo or video" />
      ) : null}
    </div>
  );
}
