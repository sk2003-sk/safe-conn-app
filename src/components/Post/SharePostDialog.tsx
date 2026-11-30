'use client';

import { Dialog } from '@/components/ui/Dialog';
import { toast } from '@/store/useToast';

export function SharePostDialog({ url, onClose }: { url: string; onClose: () => void }) {
  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      toast.success('Post link copied.');
    } catch {
      toast.error('Select the post link to copy it.');
    }
  }

  async function share() {
    if (!navigator.share) {
      await copy();
      return;
    }
    try {
      await navigator.share({ title: 'Safe Conn post', url });
    } catch (error) {
      if (!(error instanceof DOMException && error.name === 'AbortError')) await copy();
    }
  }

  return (
    <Dialog title="Share post" onClose={onClose} showAlertIcon={false}>
      <input className="input" aria-label="Post link" readOnly value={url} onFocus={(event) => event.target.select()} />
      <div className="dialog-actions share-post-actions">
        <button type="button" className="btn btn-primary" onClick={share}>Share link</button>
        <button type="button" className="btn btn-ghost" onClick={copy}>Copy link</button>
        <button type="button" className="btn btn-ghost" onClick={onClose}>Close</button>
      </div>
    </Dialog>
  );
}
