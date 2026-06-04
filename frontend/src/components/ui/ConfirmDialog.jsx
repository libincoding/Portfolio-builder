import React from 'react';

export default function ConfirmDialog({
  open,
  title = 'Confirm',
  message = 'Are you sure?',
  confirmText = 'Confirm',
  cancelText = 'Cancel',
  onConfirm,
  onCancel,
}) {
  if (!open) return null;

  return (
    <div
      className="pb-modal-overlay"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onCancel?.();
      }}
    >
      <div className="pb-modal" style={{ maxWidth: 420 }}>
        <div className="pb-modal-header">
          <div style={{ fontWeight: 900, fontSize: 16 }}>{title}</div>
          <button type="button" className="icon-btn" onClick={onCancel} aria-label="Close confirmation">
            ×
          </button>
        </div>
        <div className="pb-modal-body" style={{ display: 'grid', gap: 14 }}>
          <div style={{ color: '#e2e8f0', fontSize: 14, lineHeight: 1.5 }}>{message}</div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
            <button type="button" className="icon-btn" onClick={onCancel}>
              {cancelText}
            </button>
            <button type="button" className="btn btn-primary" onClick={onConfirm}>
              {confirmText}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
