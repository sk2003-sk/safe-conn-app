'use client';

import { LoadingSkeleton } from '@/components/ui/LoadingSkeleton';
import { useEffect, useRef, useState } from 'react';
import { normalizeVideoTrim, videoTrimProgress } from '@/lib/videoTrim.mjs';
import { toast } from '@/store/useToast';

function stamp(seconds: number) {
  const value = Math.max(0, Math.floor(seconds));
  return `${Math.floor(value / 60)}:${String(value % 60).padStart(2, '0')}`;
}

export default function VideoTrimEditor({
  file, disabled, onFileChange, onWorkingChange,
}: {
  file: File;
  disabled: boolean;
  onFileChange: (file: File) => void;
  onWorkingChange: (working: boolean) => void;
}) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [source, setSource] = useState('');
  const [duration, setDuration] = useState(0);
  const [start, setStart] = useState(0);
  const [end, setEnd] = useState(0);
  const [progress, setProgress] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const url = URL.createObjectURL(file);
    setSource(url);
    setDuration(0);
    setStart(0);
    setEnd(0);
    setProgress(0);
    setError('');
    return () => URL.revokeObjectURL(url);
  }, [file]);

  const applyTrim = async () => {
    const video = videoRef.current;
    if (!video || busy) return;
    const trim = normalizeVideoTrim(start, end, duration);
    if (!trim) {
      setError('Choose a video range that is at least one second long.');
      return;
    }
    const element = video as HTMLVideoElement & {
      captureStream?: () => MediaStream;
      mozCaptureStream?: () => MediaStream;
      webkitCaptureStream?: () => MediaStream;
    };
    const capture = element.captureStream || element.mozCaptureStream || element.webkitCaptureStream;
    if (!capture || typeof MediaRecorder === 'undefined') {
      setError('Video trimming is not supported in this browser. The original video is still ready to publish.');
      return;
    }
    const mimeType = ['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm', 'video/mp4']
      .find((type) => MediaRecorder.isTypeSupported(type));
    if (!mimeType) {
      setError('This browser cannot export a trimmed video. The original video is still ready to publish.');
      return;
    }

    let stream: MediaStream | null = null;
    let stopTimer: ReturnType<typeof setTimeout> | undefined;
    try {
      setBusy(true);
      onWorkingChange(true);
      setProgress(0);
      setError('');
      video.pause();
      video.currentTime = trim.start;
      await new Promise<void>((resolve, reject) => {
        if (Math.abs(video.currentTime - trim.start) < 0.05) return resolve();
        const timer = setTimeout(() => reject(new Error('Could not seek to the video start point.')), 8000);
        video.addEventListener('seeked', () => { clearTimeout(timer); resolve(); }, { once: true });
        video.addEventListener('error', () => { clearTimeout(timer); reject(new Error('Could not seek in this video.')); }, { once: true });
      });
      stream = capture.call(element);
      if (!stream.getVideoTracks().length) throw new Error('The browser could not capture this video.');
      const recorder = new MediaRecorder(stream, { mimeType });
      const chunks: Blob[] = [];
      const trimmed = await new Promise<Blob>((resolve, reject) => {
        const stop = () => { if (recorder.state !== 'inactive') recorder.stop(); };
        const update = () => {
          setProgress(videoTrimProgress(video.currentTime, trim.start, trim.end));
          if (video.currentTime >= trim.end) { video.pause(); stop(); }
        };
        recorder.addEventListener('dataavailable', (event) => { if (event.data.size) chunks.push(event.data); });
        recorder.addEventListener('stop', () => {
          video.removeEventListener('timeupdate', update);
          resolve(new Blob(chunks, { type: mimeType.split(';')[0] }));
        }, { once: true });
        recorder.addEventListener('error', () => {
          video.removeEventListener('timeupdate', update);
          reject(new Error('The browser could not export this trim.'));
        }, { once: true });
        video.addEventListener('timeupdate', update);
        stopTimer = setTimeout(stop, (trim.end - trim.start + 3) * 1000);
        recorder.start(250);
        void video.play().catch(() => reject(new Error('Press the trim button again to allow video playback.')));
      });
      if (!trimmed.size) throw new Error('The trimmed video was empty.');
      const extension = trimmed.type === 'video/mp4' ? 'mp4' : 'webm';
      const trimmedFile = new File([trimmed], file.name.replace(/\.[^.]+$/, '') + `-trimmed.${extension}`, {
        type: trimmed.type,
        lastModified: Date.now(),
      });
      onFileChange(trimmedFile);
      toast.success(`Trimmed video ready (${stamp(trim.end - trim.start)}).`);
    } catch (trimError) {
      const message = trimError instanceof Error ? trimError.message : 'Could not trim this video.';
      setError(message);
    } finally {
      if (stopTimer) clearTimeout(stopTimer);
      video.pause();
      stream?.getTracks().forEach((track) => track.stop());
      setBusy(false);
      onWorkingChange(false);
    }
  };

  return (
    <div className="video-trim-editor">
      <div className="video-trim-heading">
        <strong>Video editor</strong>
        <span className="hint">Choose a start and end point before sharing this clip.</span>
      </div>
      {source ? <video ref={videoRef} className="video-trim-preview" src={source} controls={!busy} playsInline preload="metadata"
        onLoadedMetadata={(event) => {
          const seconds = event.currentTarget.duration;
          if (Number.isFinite(seconds) && seconds > 0) { setDuration(seconds); setEnd(seconds); }
        }} /> : null}
      {duration > 0 ? (
        <div className="video-trim-controls">
          <label>Start <strong>{stamp(start)}</strong>
            <input aria-label="Trim start" type="range" min="0" max={duration} step="0.1" value={start} disabled={disabled || busy}
              onChange={(event) => setStart(Math.min(Number(event.target.value), Math.max(0, end - 1)))} />
          </label>
          <label>End <strong>{stamp(end)}</strong>
            <input aria-label="Trim end" type="range" min="0" max={duration} step="0.1" value={end} disabled={disabled || busy}
              onChange={(event) => setEnd(Math.max(Number(event.target.value), Math.min(duration, start + 1)))} />
          </label>
          <div className="video-trim-actions">
            <span className="hint">{busy ? `Exporting trim ${Math.round(progress * 100)}% · original audio included` : `${stamp(Math.max(0, end - start))} selected`}</span>
            <button type="button" className="btn btn-ghost" disabled={disabled || busy || end - start < 1} onClick={() => void applyTrim()}>
              {busy ? 'Trimming…' : 'Apply trim'}
            </button>
          </div>
          {error ? <p className="video-trim-error" role="alert">{error}</p> : null}
        </div>
      ) : <LoadingSkeleton kind="media" label="Loading video preview" />}
    </div>
  );
}
