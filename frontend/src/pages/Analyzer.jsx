import { useCallback, useEffect, useMemo, useState } from 'react';
import Sidebar from '../components/Sidebar.jsx';
import Button from '../components/Button.jsx';
import Card from '../components/Card.jsx';
import ProfessionSelect from '../components/analyzer/ProfessionSelect.jsx';
import UploadBox from '../components/analyzer/UploadBox.jsx';
import ScoreCard from '../components/analyzer/ScoreCard.jsx';
import SuggestionList from '../components/analyzer/SuggestionList.jsx';
import HistoryPanel from '../components/analyzer/HistoryPanel.jsx';
import { analyzePortfolio, deleteAnalyzerHistoryItem, getAnalyzerHistory } from '../services/analyzerService.js';

const isAllowedFile = (file) => {
  if (!file) return false;
  const name = String(file.name || '').toLowerCase();
  const okExt = name.endsWith('.pdf') || name.endsWith('.pptx') || name.endsWith('.png') || name.endsWith('.jpg') || name.endsWith('.jpeg');
  const okMime = String(file.type || '').toLowerCase().includes('pdf') || String(file.type || '').toLowerCase().includes('presentation') || String(file.type || '').toLowerCase().startsWith('image/');
  return okExt || okMime;
};

const friendlyError = (e, fallback) => {
  const withRequestId = (msg) => {
    const rid = String(e?.requestId || '').trim();
    return rid ? `${msg} (Request ID: ${rid})` : msg;
  };
  const code = e?.code || '';
  if (code === 'NO_TOKEN') return withRequestId('Please sign in to use the analyzer.');
  if (code === 'TOKEN_EXPIRED') return withRequestId('Your session expired. Please sign in again.');
  if (code === 'INVALID_TOKEN') return withRequestId('Invalid session. Please sign in again.');
  if (code === 'UNAUTHORIZED') return withRequestId('Unauthorized. Please sign in again.');
  if (code === 'SUPABASE_NOT_CONFIGURED')
    return withRequestId(
      'Backend auth is not configured. Set SUPABASE_URL and SUPABASE_ANON_KEY in backend .env and restart the backend.'
    );
  if (code === 'AUTH_UNAVAILABLE') return withRequestId('Auth service unavailable. Please try again.');
  if (code === 'NETWORK_ERROR')
    return withRequestId('Backend is not reachable. Start the backend on http://localhost:5000 and refresh.');
  if (e?.status === 401) return withRequestId('Unauthorized. Please sign in again.');
  return withRequestId(e?.message || fallback);
};

export default function Analyzer() {
  const [profession, setProfession] = useState('');
  const [file, setFile] = useState(null);
  const [analyzing, setAnalyzing] = useState(false);
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');

  const [history, setHistory] = useState([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyError, setHistoryError] = useState('');

  const [toast, setToast] = useState(null);
  const [confirming, setConfirming] = useState(false);
  const [pendingDelete, setPendingDelete] = useState(null);
  const [deletingId, setDeletingId] = useState('');

  const canAnalyze = useMemo(() => Boolean(profession && file && isAllowedFile(file) && file.size <= 75 * 1024 * 1024), [profession, file]);

  const loadHistory = useCallback(async () => {
    setHistoryError('');
    setHistoryLoading(true);
    try {
      const data = await getAnalyzerHistory({ limit: 20 });
      setHistory(Array.isArray(data) ? data : []);
    } catch (e) {
      console.warn('[analyzer] history request failed', { status: e?.status, code: e?.code, requestId: e?.requestId });
      setHistoryError(friendlyError(e, 'Failed to load history.'));
    } finally {
      setHistoryLoading(false);
    }
  }, []);

  useEffect(() => {
    loadHistory();
  }, [loadHistory]);

  useEffect(() => {
    if (!toast) return undefined;
    const t = window.setTimeout(() => setToast(null), 3200);
    return () => window.clearTimeout(t);
  }, [toast]);

  const handleAnalyze = async () => {
    setError('');
    setResult(null);
    if (!profession) {
      setError('Select a profession.');
      return;
    }
    if (!file) {
      setError('Upload a file.');
      return;
    }
    if (!isAllowedFile(file)) {
      setError('Unsupported file type.');
      return;
    }
    if (file.size > 75 * 1024 * 1024) {
      setError('File too large (max 75MB).');
      return;
    }

    setAnalyzing(true);
    try {
      const data = await analyzePortfolio({ profession, file });
      setResult(data);
      await loadHistory();
    } catch (e) {
      console.warn('[analyzer] analyze request failed', { status: e?.status, code: e?.code, requestId: e?.requestId });
      setError(friendlyError(e, 'Analyze failed.'));
    } finally {
      setAnalyzing(false);
    }
  };

  const requestDelete = useCallback((item) => {
    if (!item?.id) return;
    setPendingDelete(item);
    setConfirming(true);
  }, []);

  const confirmDelete = async () => {
    const id = String(pendingDelete?.id || '').trim();
    if (!id || deletingId) return;

    const prevHistory = history;
    setConfirming(false);
    setDeletingId(id);
    setHistory((curr) => curr.filter((x) => String(x?.id || '') !== id));
    setHistoryError('');
    if (String(result?.id || '') === id) setResult(null);

    try {
      await deleteAnalyzerHistoryItem(id);
      setToast({ type: 'success', message: 'Deleted.' });
    } catch (e) {
      console.warn('[analyzer] delete request failed', { status: e?.status, code: e?.code, requestId: e?.requestId });
      setHistory(prevHistory);
      setToast({ type: 'error', message: friendlyError(e, 'Failed to delete analysis.') });
    } finally {
      setDeletingId('');
      setPendingDelete(null);
    }
  };

  const historyItems = useMemo(() => {
    return (Array.isArray(history) ? history : []).map((item) => ({
      ...item,
      deleting: String(item?.id || '') === deletingId,
      onDelete: deletingId ? undefined : () => requestDelete(item),
    }));
  }, [history, deletingId, requestDelete]);

  return (
    <div className="app-container">
      <Sidebar />
      <main className="main-content">
        <header className="header">
          <div className="user-welcome">
            <h1>Portfolio Analyzer</h1>
            <p>Upload a portfolio file, score it, and get targeted suggestions.</p>
          </div>
        </header>

        {toast ? (
          <div
            role={toast.type === 'error' ? 'alert' : 'status'}
            style={{
              position: 'sticky',
              top: 12,
              zIndex: 20,
              marginBottom: 12,
              display: 'flex',
              justifyContent: 'flex-end',
              pointerEvents: 'none',
            }}
          >
            <div
              style={{
                pointerEvents: 'auto',
                minWidth: 240,
                maxWidth: 520,
                padding: '10px 12px',
                borderRadius: 14,
                border: `1px solid ${toast.type === 'error' ? 'rgba(239,68,68,0.35)' : 'rgba(34,197,94,0.35)'}`,
                background: toast.type === 'error' ? 'rgba(239,68,68,0.12)' : 'rgba(34,197,94,0.12)',
                color: '#e2e8f0',
                fontWeight: 900,
                boxShadow: '0 18px 55px rgba(0,0,0,0.45)',
                backdropFilter: 'blur(10px)',
              }}
            >
              {toast.message}
            </div>
          </div>
        ) : null}

        <div style={{ display: 'grid', gridTemplateColumns: '1.2fr 0.8fr', gap: 18, alignItems: 'start' }}>
          <div style={{ display: 'grid', gap: 14 }}>
            <Card title="Analyze">
              <div style={{ display: 'grid', gap: 14 }}>
                <ProfessionSelect value={profession} onChange={(e) => setProfession(e.currentTarget.value)} disabled={analyzing} />
                <UploadBox file={file} onPickFile={(f) => setFile(f)} onClear={() => setFile(null)} disabled={analyzing} />
                {error ? (
                  <div role="alert" style={{ color: '#FCA5A5', fontWeight: 800 }}>
                    {error}
                  </div>
                ) : null}
                <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
                  <Button type="button" onClick={handleAnalyze} disabled={!canAnalyze} loading={analyzing}>
                    Analyze
                  </Button>
                  {analyzing ? <div style={{ opacity: 0.85 }}>Processing…</div> : null}
                </div>
              </div>
            </Card>

            <ScoreCard result={result} />
            <SuggestionList result={result} />
          </div>

          <div style={{ display: 'grid', gap: 14 }}>
            <HistoryPanel
              items={historyItems}
              loading={historyLoading}
              error={historyError}
              onRefresh={loadHistory}
              onSelect={(item) => {
                setResult(item);
                setError('');
              }}
            />
          </div>
        </div>

        {confirming ? (
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Delete this analysis?"
            onMouseDown={(e) => {
              if (e.target === e.currentTarget) {
                setConfirming(false);
                setPendingDelete(null);
              }
            }}
            style={{
              position: 'fixed',
              inset: 0,
              zIndex: 9998,
              display: 'grid',
              placeItems: 'center',
              padding: 18,
              background: 'rgba(2,6,23,0.7)',
              backdropFilter: 'blur(10px)',
            }}
          >
            <div
              style={{
                width: 'min(520px, 100%)',
                borderRadius: 16,
                border: '1px solid rgba(148,163,184,0.20)',
                background: 'rgba(15,23,42,0.92)',
                boxShadow: '0 35px 95px rgba(0,0,0,0.55)',
                overflow: 'hidden',
              }}
            >
              <div
                style={{
                  padding: '14px 16px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 12,
                  borderBottom: '1px solid rgba(148,163,184,0.12)',
                  background: 'rgba(255,255,255,0.04)',
                }}
              >
                <div style={{ fontWeight: 950, letterSpacing: '-0.01em' }}>Delete this analysis?</div>
                <button
                  type="button"
                  aria-label="Close"
                  onClick={() => {
                    setConfirming(false);
                    setPendingDelete(null);
                  }}
                  style={{
                    width: 34,
                    height: 34,
                    borderRadius: 10,
                    border: '1px solid rgba(148,163,184,0.18)',
                    background: 'rgba(148,163,184,0.08)',
                    color: '#cbd5e1',
                    cursor: 'pointer',
                    display: 'grid',
                    placeItems: 'center',
                    fontWeight: 900,
                  }}
                >
                  ×
                </button>
              </div>

              <div style={{ padding: 16, display: 'grid', gap: 14 }}>
                <div style={{ color: 'rgba(226,232,240,0.9)', fontWeight: 800 }}>Delete this analysis?</div>

                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    onClick={() => {
                      setConfirming(false);
                      setPendingDelete(null);
                    }}
                    style={{
                      borderRadius: 12,
                      border: '1px solid rgba(148,163,184,0.22)',
                      background: 'rgba(148,163,184,0.08)',
                      color: '#e2e8f0',
                      padding: '10px 14px',
                      fontWeight: 900,
                      cursor: 'pointer',
                    }}
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={confirmDelete}
                    disabled={deletingId.length > 0}
                    style={{
                      borderRadius: 12,
                      border: '1px solid rgba(239,68,68,0.30)',
                      background: deletingId.length > 0 ? 'rgba(239,68,68,0.15)' : 'rgba(239,68,68,0.22)',
                      color: '#fee2e2',
                      padding: '10px 14px',
                      fontWeight: 950,
                      cursor: deletingId.length > 0 ? 'not-allowed' : 'pointer',
                      boxShadow: '0 16px 40px rgba(239,68,68,0.15)',
                      transition: 'transform 160ms ease, filter 160ms ease',
                    }}
                    onMouseEnter={(e) => {
                      if (deletingId.length > 0) return;
                      e.currentTarget.style.transform = 'translateY(-1px)';
                      e.currentTarget.style.filter = 'brightness(1.05)';
                    }}
                    onMouseLeave={(e) => {
                      e.currentTarget.style.transform = 'translateY(0px)';
                      e.currentTarget.style.filter = 'none';
                    }}
                  >
                    Delete
                  </button>
                </div>
              </div>
            </div>
          </div>
        ) : null}
      </main>
    </div>
  );
}
