'use client';

import { useEffect } from 'react';
import { useCreateUI } from '@/contexts/CreateContext';
import CreatePost from '@/components/Post/CreatePost';
import CreateStory from '@/components/Story/CreateStory';
import { Icon } from '@/components/ui/Icon';

export function CreateModal() {
  const { kind, closeCreate } = useCreateUI();

  useEffect(() => {
    if (!kind) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') closeCreate();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [kind, closeCreate]);

  if (!kind) return null;

  return (
    <div className="modal-backdrop" role="presentation" onClick={closeCreate}>
      <div
        className="create-modal"
        role="dialog"
        aria-modal="true"
        aria-label={kind === 'post' ? 'Create a post' : 'Add to your story'}
        onClick={(event) => event.stopPropagation()}
      >
        <header className="create-modal-head">
          <span>{kind === 'post' ? 'New post' : 'Add to your story'}</span>
          <button type="button" className="icon-btn" onClick={closeCreate} aria-label="Close">
            <Icon name="x" size={18} />
          </button>
        </header>
        <div className="create-modal-body">
          {kind === 'post' ? <CreatePost onPublished={closeCreate} /> : <CreateStory onPublished={closeCreate} />}
        </div>
      </div>
    </div>
  );
}
