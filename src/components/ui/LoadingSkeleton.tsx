import type { ReactNode } from 'react';

export type SkeletonKind = 'feed' | 'posts' | 'stories' | 'people' | 'grid' | 'profile' | 'chat' | 'messages' | 'settings' | 'dashboard' | 'video' | 'media' | 'form' | 'rows' | 'row' | 'button';

function repeat(count: number, render: (index: number) => ReactNode) {
  return Array.from({ length: count }, (_, index) => render(index));
}

function Lines() {
  return <span className="skeleton-lines"><span className="skeleton-shape" /><span className="skeleton-shape" /></span>;
}

function Rows({ count = 4 }: { count?: number }) {
  return <div className="skeleton-rows">{repeat(count, (index) => (
    <div className="skeleton-row" key={index}><span className="skeleton-shape skeleton-avatar" /><Lines /></div>
  ))}</div>;
}

function Tiles() {
  return <div className="skeleton-grid">{repeat(6, (index) => <span className="skeleton-shape skeleton-tile" key={index} />)}</div>;
}

function Stories() {
  return <div className="skeleton-stories">{repeat(4, (index) => (
    <span className="skeleton-story" key={index}><span className="skeleton-shape skeleton-avatar" /><span className="skeleton-shape" /></span>
  ))}</div>;
}

function Posts() {
  return <div className="skeleton-stack">{repeat(2, (index) => (
    <div className="feed-card skeleton-post" key={index}><Rows count={1} /><span className="skeleton-shape skeleton-media" /><Lines /></div>
  ))}</div>;
}

function Bubbles() {
  return <div className="skeleton-bubbles">{repeat(4, (index) => <span className="skeleton-shape" key={index} />)}</div>;
}

function Shapes({ kind }: { kind: SkeletonKind }) {
  switch (kind) {
    case 'feed': return <div className="skeleton-stack"><Stories /><Rows count={1} /><Posts /></div>;
    case 'posts': return <Posts />;
    case 'stories': return <Stories />;
    case 'grid': return <Tiles />;
    case 'profile': return <div className="skeleton-stack"><div className="feed-card skeleton-profile"><span className="skeleton-shape skeleton-avatar" /><Lines /></div><Tiles /></div>;
    case 'chat': return <div className="skeleton-chat"><Rows count={5} /><Bubbles /></div>;
    case 'messages': return <Bubbles />;
    case 'settings': return <div className="skeleton-stack">{repeat(3, (index) => <div className="feed-card skeleton-panel" key={index}><Lines /></div>)}</div>;
    case 'dashboard': return <div className="skeleton-stack"><div className="skeleton-grid skeleton-metrics">{repeat(3, (index) => <span className="skeleton-shape" key={index} />)}</div><Rows /></div>;
    case 'video': return <span className="skeleton-shape skeleton-video" />;
    case 'media': return <span className="skeleton-shape skeleton-media" />;
    case 'form': return <div className="skeleton-form">{repeat(3, (index) => <span className="skeleton-shape" key={index} />)}</div>;
    case 'row': return <Rows count={1} />;
    case 'button': return <span className="skeleton-shape skeleton-button" />;
    default: return <Rows />;
  }
}

export function LoadingSkeleton({ kind = 'rows', label, className = '' }: { kind?: SkeletonKind; label: string; className?: string }) {
  return <div className={`loading-skeleton ${className}`} role="status" aria-label={label} aria-busy="true">
    <div aria-hidden="true"><Shapes kind={kind} /></div>
  </div>;
}

export function RouteSkeleton({ kind, label }: { kind: SkeletonKind; label: string }) {
  return <div className="page feed-page route-loading" data-startup-pending="">
    <div className={`feed-column${kind === 'chat' ? ' skeleton-wide' : ''}`}>
      <span className="skeleton-shape skeleton-heading" aria-hidden="true" />
      <LoadingSkeleton kind={kind} label={label} />
    </div>
  </div>;
}
