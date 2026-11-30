export default function Loading() {
  return (
    <div className="page feed-page route-loading" aria-busy="true" aria-label="Loading page">
      <div className="navigation-progress" role="status" aria-label="Loading page" />
      <div className="feed-column" aria-hidden="true">
        <div className="route-skeleton-heading" />
        <div className="feed-card route-skeleton-card">
          <div className="route-skeleton-avatar" />
          <div className="route-skeleton-heading" />
        </div>
      </div>
    </div>
  );
}
