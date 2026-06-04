import Card from '../Card.jsx';

const renderKeyword = (k) => {
  const keyword = k?.keyword || '';
  const weight = Number(k?.weight || 0);
  return `${keyword} (${weight})`;
};

export default function SuggestionList({ result }) {
  if (!result) return null;

  const matched = Array.isArray(result.matchedKeywords) ? result.matchedKeywords : [];
  const missing = Array.isArray(result.missingKeywords) ? result.missingKeywords : [];
  const suggestions = Array.isArray(result.suggestions) ? result.suggestions : [];
  const tips = Array.isArray(result.improvementTips) ? result.improvementTips : [];

  return (
    <div style={{ display: 'grid', gap: 14 }}>
      <Card title="Keyword Match">
        <div style={{ display: 'grid', gap: 12 }}>
          <div style={{ display: 'grid', gap: 6 }}>
            <div style={{ fontWeight: 800 }}>Matched</div>
            {matched.length ? (
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                {matched.map((k) => (
                  <span
                    key={k.keyword}
                    style={{
                      padding: '6px 10px',
                      borderRadius: 999,
                      background: 'rgba(34,197,94,0.15)',
                      border: '1px solid rgba(34,197,94,0.35)',
                      fontWeight: 700,
                    }}
                  >
                    {renderKeyword(k)}
                  </span>
                ))}
              </div>
            ) : (
              <div style={{ opacity: 0.8 }}>None</div>
            )}
          </div>

          <div style={{ display: 'grid', gap: 6 }}>
            <div style={{ fontWeight: 800 }}>Missing</div>
            {missing.length ? (
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                {missing.map((k) => (
                  <span
                    key={k.keyword}
                    style={{
                      padding: '6px 10px',
                      borderRadius: 999,
                      background: 'rgba(239,68,68,0.12)',
                      border: '1px solid rgba(239,68,68,0.35)',
                      fontWeight: 700,
                    }}
                  >
                    {renderKeyword(k)}
                  </span>
                ))}
              </div>
            ) : (
              <div style={{ opacity: 0.8 }}>None</div>
            )}
          </div>
        </div>
      </Card>

      <Card title="Suggestions">
        {suggestions.length ? (
          <ul style={{ margin: 0, paddingLeft: 18 }}>
            {suggestions.map((s, idx) => (
              <li key={`${idx}-${s}`}>{s}</li>
            ))}
          </ul>
        ) : (
          <div style={{ opacity: 0.8 }}>No suggestions.</div>
        )}
      </Card>

      <Card title="Improvement Tips">
        {tips.length ? (
          <ul style={{ margin: 0, paddingLeft: 18 }}>
            {tips.map((t, idx) => (
              <li key={`${idx}-${t}`}>{t}</li>
            ))}
          </ul>
        ) : (
          <div style={{ opacity: 0.8 }}>No tips.</div>
        )}
      </Card>
    </div>
  );
}

