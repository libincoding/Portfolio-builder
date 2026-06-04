import Card from '../Card.jsx';

const clamp = (n, min, max) => Math.max(min, Math.min(max, n));

export default function ScoreCard({ result }) {
  if (!result) return null;
  const score = clamp(Number(result.score || 0), 0, 100);
  const tone = score >= 80 ? '#22C55E' : score >= 55 ? '#F59E0B' : '#EF4444';

  return (
    <Card title="Score" variant="surface">
      <div style={{ display: 'grid', gap: 12 }}>
        <div style={{ display: 'flex', alignItems: 'baseline', gap: 12 }}>
          <div style={{ fontSize: 40, fontWeight: 900, color: tone }}>{score}</div>
          <div style={{ opacity: 0.8 }}>/ 100</div>
        </div>
        <div style={{ height: 10, background: 'rgba(148,163,184,0.35)', borderRadius: 999, overflow: 'hidden' }}>
          <div style={{ width: `${score}%`, height: '100%', background: tone }} />
        </div>
        {Array.isArray(result.fileQualityWarnings) && result.fileQualityWarnings.length ? (
          <div style={{ display: 'grid', gap: 6 }}>
            <div style={{ fontWeight: 800 }}>File quality warnings</div>
            <ul style={{ margin: 0, paddingLeft: 18, opacity: 0.9 }}>
              {result.fileQualityWarnings.map((w, idx) => (
                <li key={`${idx}-${w}`}>{w}</li>
              ))}
            </ul>
          </div>
        ) : null}
      </div>
    </Card>
  );
}

