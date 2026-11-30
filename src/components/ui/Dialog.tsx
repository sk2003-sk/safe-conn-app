'use client';

import { useEffect, type ReactNode } from 'react';
import { Icon } from './Icon';

export function Dialog({
  title,
  children,
  onClose,
  showAlertIcon = true,
}: {
  title: string;
  children: ReactNode;
  onClose: () => void;
  showAlertIcon?: boolean;
}) {
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div className="modal-backdrop" role="presentation" onClick={onClose}>
      <div
        className="modal"
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onClick={(event) => event.stopPropagation()}
      >
        <h3>
          {showAlertIcon ? <Icon name="alert" size={18} style={{ color: 'var(--bad)' }} /> : null}
          {title}
        </h3>
        {children}
      </div>
    </div>
  );
}

export function SafetyDialog({
  reasons,
  onClose,
  actionLabel = 'Edit message',
}: {
  reasons: string[];
  onClose: () => void;
  actionLabel?: string;
}) {
  return (
    <Dialog title="Blocked by the AI safety check" onClose={onClose}>
      <p>
        This content breaks the community guidelines, so it was not sent. Remove the flagged parts and try
        again.
      </p>
      <ul className="reason-list">
        {reasons.map((reason) => (
          <li key={reason}>
            <Icon name="shield" size={14} />
            {reason}
          </li>
        ))}
      </ul>
      <div className="dialog-actions">
        <button type="button" className="btn btn-primary" onClick={onClose}>
          {actionLabel}
        </button>
      </div>
    </Dialog>
  );
}
