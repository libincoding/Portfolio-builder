import React from 'react';

export default function PromptSuggestionChips({ suggestions = [], value = '', onSelect, disabled = false }) {
  const normalized = String(value || '').trim();
  return (
    <div className="ai-gen__chips" role="list" aria-label="Prompt suggestions">
      {suggestions.map((s) => {
        const label = String(s?.label || s?.prompt || '').trim();
        const prompt = String(s?.prompt || s?.label || '').trim();
        const selected = Boolean(prompt) && normalized === prompt;
        return (
          <button
            key={label || prompt}
            type="button"
            role="listitem"
            className={['ai-gen__chip', selected ? 'is-selected' : ''].filter(Boolean).join(' ')}
            onClick={() => onSelect?.(prompt)}
            disabled={disabled || !prompt}
          >
            {label || prompt}
          </button>
        );
      })}
    </div>
  );
}

