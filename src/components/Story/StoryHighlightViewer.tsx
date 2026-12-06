'use client';

import { useEffect, useState } from 'react';
import type { StoryHighlight } from '@/types';

export function StoryHighlightViewer({ highlight, onClose }: { highlight: StoryHighlight; onClose: () => void }) {
  const [index, setIndex] = useState(0);
  const story = highlight.stories[index];

  useEffect(() => {
    if (!story) return;
    const advance = () => setIndex((current) => current + 1 >= highlight.stories.length ? -1 : current + 1);
    const timer = story.fileType === 'video' ? undefined : setTimeout(advance, 6000);
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
      if (event.key === 'ArrowRight') advance();
      if (event.key === 'ArrowLeft') setIndex((current) => Math.max(0, current - 1));
    };
    window.addEventListener('keydown', onKey);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('keydown', onKey);
    };
  }, [highlight.stories.length, onClose, story]);

  useEffect(() => {
    if (index < 0 || index >= highlight.stories.length) onClose();
  }, [highlight.stories.length, index, onClose]);

  if (!story) return null;

  const next = () => setIndex((current) => current + 1 >= highlight.stories.length ? -1 : current + 1);
  const previous = () => setIndex((current) => Math.max(0, current - 1));

  return (
    <div className="highlight-overlay" role="dialog" aria-modal="true" aria-label={`${highlight.title} highlight`} onClick={onClose}>
      <section className="highlight-viewer" onClick={(event) => event.stopPropagation()}>
        <div className="story-bars" aria-hidden="true">
          {highlight.stories.map((item, barIndex) => <div className="story-bar" key={item.id}>
            <span className={barIndex < index ? 'done' : barIndex === index && story.fileType !== 'video' ? 'running' : ''} />
          </div>)}
        </div>
        <header className="highlight-viewer-head">
          <h2>{highlight.title}</h2>
          <button className="icon-btn highlight-viewer-close" type="button" aria-label="Close Highlight" onClick={onClose}>×</button>
        </header>
        <div className="highlight-viewer-stage">
          {story.fileType === 'video'
            ? <video key={story.id} src={story.fileUrl} autoPlay muted playsInline onEnded={next} aria-label="Story Highlight video" />
            : <img key={story.id} src={story.fileUrl} alt="Story Highlight" />}
          <button className="highlight-viewer-nav previous" type="button" aria-label="Previous Story" onClick={previous} />
          <button className="highlight-viewer-nav next" type="button" aria-label="Next Story" onClick={next} />
          <span className="highlight-viewer-count">{index + 1} / {highlight.stories.length}</span>
        </div>
      </section>
    </div>
  );
}
