import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';

const normalizeTag = (value) => String(value || '').trim().replace(/\s+/g, ' ');

const parseTags = (value) => {
  const raw = String(value || '');
  const parts = raw
    .split(',')
    .map((s) => normalizeTag(s))
    .filter(Boolean);
  const seen = new Set();
  const out = [];
  for (const p of parts) {
    const key = p.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(p);
  }
  return out;
};

const serializeTags = (tags) => tags.map((t) => normalizeTag(t)).filter(Boolean).join(', ');

export default function SkillTagInput({
  value,
  onChange,
  maxTags = 15,
  placeholder = 'Type a skill and press Enter',
  disabled = false,
  id,
}) {
  const tags = useMemo(() => parseTags(value), [value]);
  const [draft, setDraft] = useState('');
  const inputRef = useRef(null);

  useEffect(() => {
    if (!tags.length && !String(value || '').trim()) return;
    const normalized = serializeTags(tags);
    if (normalized === String(value || '')) return;
    onChange?.(normalized);
  }, [onChange, tags, value]);

  const commitTag = useCallback(
    (raw) => {
      if (disabled) return;
      const nextTag = normalizeTag(raw);
      if (!nextTag) return;
      if (tags.length >= maxTags) return;
      const exists = tags.some((t) => t.toLowerCase() === nextTag.toLowerCase());
      if (exists) return;
      const next = [...tags, nextTag];
      onChange?.(serializeTags(next));
      setDraft('');
      window.requestAnimationFrame(() => inputRef.current?.focus());
    },
    [disabled, maxTags, onChange, tags]
  );

  const removeAt = useCallback(
    (index) => {
      if (disabled) return;
      const next = tags.filter((_, i) => i !== index);
      onChange?.(serializeTags(next));
      window.requestAnimationFrame(() => inputRef.current?.focus());
    },
    [disabled, onChange, tags]
  );

  const removeLast = useCallback(() => {
    if (disabled) return;
    if (!tags.length) return;
    onChange?.(serializeTags(tags.slice(0, -1)));
  }, [disabled, onChange, tags]);

  return (
    <div
      className={['ai-gen__tagInput', disabled ? 'is-disabled' : ''].filter(Boolean).join(' ')}
      onClick={() => inputRef.current?.focus()}
      role="group"
      aria-label="Skills"
    >
      <div className="ai-gen__tagRow">
        {tags.map((tag, idx) => (
          <span key={`${tag}-${idx}`} className="ai-gen__tag">
            <span className="ai-gen__tagLabel">{tag}</span>
            <button
              type="button"
              className="ai-gen__tagRemove"
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                removeAt(idx);
              }}
              disabled={disabled}
              aria-label={`Remove ${tag}`}
            >
              ×
            </button>
          </span>
        ))}

        <input
          id={id}
          ref={inputRef}
          className="ai-gen__tagText"
          value={draft}
          disabled={disabled}
          placeholder={tags.length >= maxTags ? `Max ${maxTags} skills` : placeholder}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ',') {
              e.preventDefault();
              commitTag(draft);
              return;
            }
            if (e.key === 'Backspace' && !draft) {
              e.preventDefault();
              removeLast();
            }
          }}
          onPaste={(e) => {
            const text = String(e.clipboardData?.getData('text') || '');
            if (!text) return;
            if (!/[,\n]/.test(text)) return;
            e.preventDefault();
            const parts = text
              .split(/,|\n/)
              .map((p) => normalizeTag(p))
              .filter(Boolean);
            if (!parts.length) return;
            let next = [...tags];
            for (const part of parts) {
              if (next.length >= maxTags) break;
              const exists = next.some((t) => t.toLowerCase() === part.toLowerCase());
              if (exists) continue;
              next = [...next, part];
            }
            onChange?.(serializeTags(next));
            setDraft('');
          }}
        />
      </div>
      <div className="ai-gen__tagMeta">
        <span>{tags.length}/{maxTags}</span>
        <button
          type="button"
          className="ai-gen__tagClear"
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
            onChange?.('');
            setDraft('');
            window.requestAnimationFrame(() => inputRef.current?.focus());
          }}
          disabled={disabled || (!tags.length && !draft)}
        >
          Clear
        </button>
      </div>
    </div>
  );
}

