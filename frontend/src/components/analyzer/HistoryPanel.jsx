import { useEffect, useState } from 'react';
import Card from '../Card.jsx';
import Button from '../Button.jsx';
import { Trash2 } from 'lucide-react';

const formatDate = (iso) => {
  try {
    return new Date(iso).toLocaleString();
  } catch {
    return String(iso || '');
  }
};

export default function HistoryPanel({ items, loading, error, onRefresh, onSelect }) {
  const list = Array.isArray(items) ? items : [];
  const [hoveredId, setHoveredId] = useState('');
  const [supportsHover, setSupportsHover] = useState(true);

  useEffect(() => {
    try {
      const mq = window.matchMedia('(hover: hover) and (pointer: fine)');
      const update = () => setSupportsHover(Boolean(mq.matches));
      update();
      if (typeof mq.addEventListener === 'function') {
        mq.addEventListener('change', update);
        return () => mq.removeEventListener('change', update);
      }
      if (typeof mq.addListener === 'function') {
        mq.addListener(update);
        return () => mq.removeListener(update);
      }
    } catch (e) {
      void e;
    }
    return undefined;
  }, []);
  return (
    <Card
      title={
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
          <span>History</span>
          <Button type="button" size="sm" variant="secondary" onClick={onRefresh} disabled={loading}>
            Refresh
          </Button>
        </div>
      }
    >
      {error ? (
        <div role="alert" style={{ color: '#FCA5A5', fontWeight: 800 }}>
          {error}
        </div>
      ) : null}
      {loading ? <div style={{ opacity: 0.8 }}>Loading…</div> : null}
      {!loading && !list.length ? <div style={{ opacity: 0.8 }}>No history yet.</div> : null}
      <div style={{ display: 'grid', gap: 10 }}>
        {list.map((item) => {
          const id = String(item?.id || '');
          const showDelete = !supportsHover || hoveredId === id;
          const deleting = Boolean(item?.deleting);
          return (
            <div
              key={id}
              style={{ position: 'relative' }}
              onMouseEnter={() => setHoveredId(id)}
              onMouseLeave={() => setHoveredId('')}
            >
              <button
                type="button"
                onClick={() => onSelect?.(item)}
                style={{
                  width: '100%',
                  textAlign: 'left',
                  padding: 12,
                  paddingRight: 44,
                  borderRadius: 12,
                  border: '1px solid rgba(148,163,184,0.25)',
                  background: 'rgba(2,6,23,0.18)',
                  color: 'inherit',
                  cursor: 'pointer',
                  transition: 'transform 160ms ease, border-color 160ms ease, background 160ms ease',
                }}
                onFocus={() => setHoveredId(id)}
                onBlur={() => {
                  setHoveredId((prev) => (prev === id ? '' : prev));
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12 }}>
                  <div style={{ fontWeight: 900 }}>{item.score} / 100</div>
                  <div style={{ opacity: 0.8, fontSize: 12 }}>{formatDate(item.createdAt)}</div>
                </div>
                <div style={{ opacity: 0.9, marginTop: 6, wordBreak: 'break-word' }}>{item.fileName}</div>
                <div style={{ opacity: 0.75, marginTop: 4, fontSize: 12 }}>{item.profession}</div>
              </button>

              <button
                type="button"
                aria-label="Delete"
                title="Delete"
                onClick={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  item?.onDelete?.();
                }}
                disabled={!item?.onDelete || deleting}
                style={{
                  position: 'absolute',
                  top: 10,
                  right: 10,
                  width: 32,
                  height: 32,
                  borderRadius: 10,
                  border: '1px solid rgba(148,163,184,0.18)',
                  background: deleting ? 'rgba(148,163,184,0.10)' : 'rgba(148,163,184,0.08)',
                  color: deleting ? 'rgba(148,163,184,0.55)' : '#94a3b8',
                  display: 'grid',
                  placeItems: 'center',
                  cursor: deleting ? 'not-allowed' : 'pointer',
                  opacity: showDelete || deleting ? 1 : 0,
                  transform: showDelete || deleting ? 'translateY(0px) scale(1)' : 'translateY(-2px) scale(0.96)',
                  transition: 'opacity 160ms ease, transform 160ms ease, background 160ms ease, border-color 160ms ease, color 160ms ease',
                  pointerEvents: showDelete || deleting ? 'auto' : 'none',
                }}
                onMouseEnter={(e) => {
                  if (deleting) return;
                  e.currentTarget.style.background = 'rgba(239,68,68,0.14)';
                  e.currentTarget.style.borderColor = 'rgba(239,68,68,0.35)';
                  e.currentTarget.style.color = '#ef4444';
                  e.currentTarget.style.transform = 'translateY(0px) scale(1.03)';
                }}
                onMouseLeave={(e) => {
                  e.currentTarget.style.background = deleting ? 'rgba(148,163,184,0.10)' : 'rgba(148,163,184,0.08)';
                  e.currentTarget.style.borderColor = 'rgba(148,163,184,0.18)';
                  e.currentTarget.style.color = deleting ? 'rgba(148,163,184,0.55)' : '#94a3b8';
                  e.currentTarget.style.transform = showDelete || deleting ? 'translateY(0px) scale(1)' : 'translateY(-2px) scale(0.96)';
                }}
              >
                {deleting ? (
                  <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true">
                    <circle cx="12" cy="12" r="9" fill="none" stroke="rgba(148,163,184,0.35)" strokeWidth="3" />
                    <path
                      d="M21 12a9 9 0 0 0-9-9"
                      fill="none"
                      stroke="rgba(148,163,184,0.95)"
                      strokeWidth="3"
                      strokeLinecap="round"
                    >
                      <animateTransform attributeName="transform" type="rotate" from="0 12 12" to="360 12 12" dur="0.7s" repeatCount="indefinite" />
                    </path>
                  </svg>
                ) : (
                  <Trash2 size={18} />
                )}
              </button>
            </div>
          );
        })}
      </div>
    </Card>
  );
}
