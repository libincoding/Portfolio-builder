import { useMemo } from 'react';
import Button from '../Button.jsx';

const MAX_BYTES = 75 * 1024 * 1024;

export default function UploadBox({ file, onPickFile, onClear, disabled }) {
  const fileLabel = useMemo(() => {
    if (!file) return 'No file selected';
    const mb = (file.size / (1024 * 1024)).toFixed(2);
    return `${file.name} (${mb} MB)`;
  }, [file]);

  const tooLarge = Boolean(file && file.size > MAX_BYTES);

  return (
    <div style={{ display: 'grid', gap: 10 }}>
      <div style={{ fontWeight: 700 }}>Upload</div>
      <div
        style={{
          border: '1px dashed rgba(148,163,184,0.7)',
          borderRadius: 12,
          padding: 14,
          display: 'grid',
          gap: 10,
          background: 'rgba(15,23,42,0.12)',
        }}
      >
        <input
          type="file"
          accept=".pdf,.pptx,image/png,image/jpeg"
          disabled={disabled}
          onChange={(e) => {
            const f = e.currentTarget.files?.[0] || null;
            if (f) onPickFile?.(f);
          }}
        />
        <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
          <div style={{ opacity: file ? 1 : 0.7 }}>{fileLabel}</div>
          {file ? (
            <Button type="button" variant="secondary" size="sm" onClick={onClear} disabled={disabled}>
              Clear
            </Button>
          ) : null}
        </div>
        {tooLarge ? (
          <div role="alert" style={{ color: '#FCA5A5', fontWeight: 700 }}>
            File too large (max 75MB).
          </div>
        ) : null}
      </div>
    </div>
  );
}
