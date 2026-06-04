import React, { useEffect, useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import Navbar from '../components/Navbar.jsx';
import PortfolioExport from '../components/PortfolioExport.jsx';
import '../styles/quick-create.css';
import { getStorageNamespace, scopedKey } from '../utils/storageScope.js';

const loadStoredPortfolios = () => {
  if (typeof window === 'undefined') return [];
  const namespace = getStorageNamespace();
  const raw = window.localStorage.getItem(scopedKey('userPortfolios', namespace));
  if (!raw) return [];
  try {
    return JSON.parse(raw);
  } catch {
    return [];
  }
};

export default function PortfolioViewer() {
  const { id } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const [portfolio, setPortfolio] = useState(location.state?.portfolio ?? null);
  const [status, setStatus] = useState(portfolio ? 'ready' : 'loading');

  useEffect(() => {
    if (portfolio) {
      setStatus('ready');
      return;
    }
    if (!id) {
      setStatus('missing');
      return;
    }
    const stored = loadStoredPortfolios();
    const match = stored.find((entry) => entry.id === id);
    if (match) {
      setPortfolio(match);
      setStatus('ready');
    } else {
      setStatus('missing');
    }
  }, [id, portfolio]);

  if (status === 'loading') {
    return (
      <div className="page-container quick-create-page">
        <Navbar />
        <div className="page-content">
          <div className="loading-skeleton" />
        </div>
      </div>
    );
  }

  if (!portfolio || status === 'missing') {
    return (
      <div className="page-container quick-create-page">
        <Navbar />
        <div className="page-content">
          <section className="card-surface generated-panel">
            <header>
              <h2>Portfolio not found</h2>
              <p>The requested portfolio is missing or has been moved. Create a new one to continue.</p>
            </header>
            <button className="btn btn-secondary" type="button" onClick={() => navigate('/quick-create')}>
              Return to Quick Create
            </button>
          </section>
        </div>
      </div>
    );
  }

  const heroBackground = portfolio.template?.previewImage
    ? `linear-gradient(145deg, rgba(0,0,0,0.7), rgba(0,0,0,0.1)), url(${portfolio.template.previewImage})`
    : 'var(--luxury-gradient-2)';

  return (
    <div className="page-container quick-create-page portfolio-viewer-page">
      <Navbar />
      <div className="page-content">
        <section className="portfolio-viewer card-surface">
          <div className="viewer-hero" style={{ backgroundImage: heroBackground }}>
            <p className="eyebrow">Portfolio Viewer</p>
            {portfolio.profileImage ? (
              <div style={{ marginTop: 12 }}>
                <img
                  src={portfolio.profileImage}
                  alt="Profile"
                  style={{
                    width: 84,
                    height: 84,
                    borderRadius: 999,
                    objectFit: 'cover',
                    border: '1px solid rgba(255,255,255,0.25)',
                    background: 'rgba(0,0,0,0.22)',
                  }}
                />
              </div>
            ) : null}
            <h1 className="page-title">{portfolio.title}</h1>
            <p className="page-subtitle">{portfolio.tagline}</p>
          </div>
          <div className="viewer-grid">
            <div className="viewer-panel">
              <h3>Primary focus</h3>
              <p>{portfolio.focus}</p>
            </div>
            <div className="viewer-panel">
              <h3>CTA</h3>
              <p>{portfolio.cta || 'Connect with me'}</p>
            </div>
            <div className="viewer-panel">
              <h3>Template</h3>
              <p>{portfolio.template?.name}</p>
            </div>
            <div className="viewer-panel">
              <h3>Description</h3>
              <p>{portfolio.template?.description}</p>
            </div>
          </div>
          <div className="viewer-metadata">
            <div>
              <small>Created</small>
              <p>{new Date(portfolio.createdAt).toLocaleString()}</p>
            </div>
            <div>
              <small>Template badges</small>
              <div className="preview-tiles">
                {portfolio.template?.badges?.slice(0, 5).map((badge) => (
                  <span key={badge} className="tile">
                    {badge}
                  </span>
                ))}
              </div>
            </div>
          </div>
        </section>
        <PortfolioExport portfolio={portfolio} captureSelector=".portfolio-viewer" />
        <button className="btn btn-secondary" type="button" onClick={() => navigate('/quick-create')}>
          Back to Quick Create
        </button>
      </div>
    </div>
  );
}
