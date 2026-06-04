import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Folder, CheckCircle, Pencil, Trash2 } from 'lucide-react';
import { getMe } from '../services/userService.js';
import { deleteDashboardPortfolio, getPortfolios, getUserDashboardPortfolios } from '../services/portfolioService.js';
import useAuth from '../hooks/useAuth.js';
import Sidebar from '../components/Sidebar';






const statIconMap = {
  'Total Portfolios': Folder,
  Published: CheckCircle,
  Drafts: Pencil,
};

const isDemoPortfolio = (item) => {
  const id = String(item?._id || item?.id || '').toLowerCase();
  const owner = String(item?.user_id || '').toLowerCase();
  return id.startsWith('demo-') || owner === 'demo-user';
};

const buildStats = (portfolios, totalCount = 0) => [
  {
    label: 'Published',
    value: portfolios.filter((p) => p.status === 'published').length,
    change: '+2% week',
    trend: 'positive',
  },
  {
    label: 'Drafts',
    value: portfolios.filter((p) => p.status === 'draft').length,
    change: '-1 updated',
    trend: 'negative',
  },
  {
    label: 'Total Portfolios',
    value: totalCount || portfolios.length,
    change: '+8% this month',
    trend: 'positive',
  },
];

export default function Dashboard() {
  const { user } = useAuth();
  const [profile, setProfile] = useState(null);
  const [portfolios, setPortfolios] = useState([]);
  const [portfolioTotalCount, setPortfolioTotalCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState('');
  const [profileError, setProfileError] = useState(null);
  const [portfoliosError, setPortfoliosError] = useState(null);
  const [deletingId, setDeletingId] = useState('');
  const navigate = useNavigate();

  useEffect(() => {
    const load = async () => {
      setLoading(true);
      setProfileError(null);
      setPortfoliosError(null);
      let resolvedUserId = String(user?.id || '').trim();
      try {
        const me = await getMe();
        setProfile(me);
        resolvedUserId = String(me?.id || resolvedUserId || '').trim();
      } catch (error) {
        setProfileError('Failed to load profile information.');
        console.warn('Unable to fetch profile', error);
      }
      try {
        let list = [];
        let total = 0;
        if (resolvedUserId) {
          const response = await getUserDashboardPortfolios(resolvedUserId);
          list = Array.isArray(response?.portfolios) ? response.portfolios : [];
          total = Number(response?.portfolioCount ?? response?.total ?? list.length) || list.length;
        } else {
          list = await getPortfolios();
          total = list.length;
        }

        const normalized = list
          .filter((item) => !isDemoPortfolio(item))
          .map((item) => ({
            ...item,
            status: item.status || item?.data?.status || 'draft',
            views: Number(item.views ?? item?.data?.views ?? 0),
            visitors: Number(item.visitors ?? item?.data?.visitors ?? 0),
          }));

        setPortfolios(normalized);
        setPortfolioTotalCount(total || normalized.length);
      } catch (error) {
        const status = Number(error?.status);
        const requestId = String(error?.requestId || '').trim();
        const baseMessage = String(error?.message || '').trim() || 'Failed to load portfolios.';
        const statusText = Number.isFinite(status) && status > 0 ? ` (HTTP ${status})` : '';
        const requestText = requestId ? ` [request: ${requestId}]` : '';
        setPortfoliosError(`${baseMessage}${statusText}${requestText}`);
        console.warn('Unable to fetch portfolios', error);
      }
      setLoading(false);
    };
    load();
  }, [user?.id]);

  const quickStats = useMemo(() => buildStats(portfolios, portfolioTotalCount), [portfolioTotalCount, portfolios]);
  const handleQuickCreate = () => {
    const newId = `portfolio_${Date.now()}`;
    setToast('Initializing your new workspace...');
    navigate(`/portfolio/${newId}/edit`);
    setTimeout(() => setToast(''), 3000);
  };

  const handleDeleteDraft = async (portfolio) => {
    const id = String(portfolio?._id || portfolio?.id || '').trim();
    if (!id) return;
    const ok = window.confirm('Delete this draft portfolio? This action cannot be undone.');
    if (!ok) return;

    try {
      setDeletingId(id);
      setPortfoliosError(null);
      await deleteDashboardPortfolio(id);
      setPortfolios((prev) => prev.filter((item) => String(item?._id || item?.id || '') !== id));
      setPortfolioTotalCount((prev) => Math.max(0, Number(prev || 0) - 1));
      setToast('Draft deleted successfully.');
      setTimeout(() => setToast(''), 2500);
    } catch (error) {
      const message = String(error?.message || 'Failed to delete draft portfolio.');
      setPortfoliosError(message);
      console.warn('Unable to delete draft portfolio', error);
    } finally {
      setDeletingId('');
    }
  };

  return (
    <div className="app-container">
      <Sidebar />
      <main className="main-content">
        <header className="header">
          <div className="user-welcome">
            <h1>Welcome back{profile?.name ? `, ${profile.name}` : ''}</h1>
            <p>Track growth, manage portfolios, and optimize every section from one unified canvas.</p>
            {profileError && (
              <div className="error-banner" style={{ color: '#fff', background: '#EF4444', padding: '8px 16px', borderRadius: 4, margin: '12px 0', fontWeight: 'bold' }}>
                {profileError}
              </div>
            )}
          </div>
          <div className="hero-actions">
            <button type="button" className="btn btn-primary" onClick={handleQuickCreate}>
              Quick Create Portfolio
            </button>
          </div>
        </header>
        {toast && <div className="toast-banner">{toast}</div>}
        <section className="stats-section">
          {quickStats.map((stat) => (
            <article
              key={stat.label}
              className={`stat-card ${stat.label === 'Total Portfolios' ? 'stat-card--total' : ''}`}
            >
              <div className="stat-header">
                <div className={`stat-icon ${stat.trend}`}>
                  {(() => {
                    const Icon = statIconMap[stat.label] ?? Folder;
                    return <Icon size={28} strokeWidth={1.6} aria-hidden="true" />;
                  })()}
                </div>
                <span className="stat-label">{stat.label}</span>
              </div>
              <div className="stat-numbers">
                <p className="stat-value">{loading ? '...' : stat.value}</p>
              </div>
              <div className={`stat-trend ${stat.trend === 'positive' ? 'trend-up' : 'trend-down'}`}>
                <span className="trend-icon">{stat.trend === 'positive' ? '▲' : '▼'}</span>
                {stat.change}
              </div>
            </article>
          ))}
        </section>

        <section className="library-section">
          <div className="section-header">
            <div>
              <h2 className="section-title">Portfolio Library</h2>
              <p className="section-subtitle">Review published, draft, and autosaved showcases.</p>
            </div>
            <button
              type="button"
              className="btn btn-outline"
              onClick={handleQuickCreate}
            >
              Start New Portfolio
            </button>
          </div>
          <div className="portfolio-grid">
            {portfoliosError && (
              <div className="error-banner" style={{ color: '#fff', background: '#EF4444', padding: '8px 16px', borderRadius: 4, margin: '12px 0', fontWeight: 'bold' }}>
                {portfoliosError}
              </div>
            )}
            {!portfoliosError && (portfolios.length ? (
              portfolios.map((portfolio) => (
                <article className="portfolio-card" key={portfolio._id || portfolio.title}>
                  <div className="portfolio-thumbnail"></div>
                  <div className={`portfolio-status status-${(portfolio.status || 'draft').toLowerCase()}`}>
                    {portfolio.status?.toUpperCase() ?? 'DRAFT'}
                  </div>
                  <div className="portfolio-content">
                    <div className="portfolio-title">
                      {portfolio.title || 'Untitled Portfolio'}
                    </div>
                    <div className="portfolio-meta">
                      <span className="meta-item">{portfolio.views} views</span>
                      <span className="meta-item">{portfolio.visitors} visitors</span>
                    </div>
                    <div className="portfolio-actions">
                      <button 
                        className="portfolio-btn primary" 
                        type="button"
                        onClick={() => navigate(`/portfolio/${portfolio.builderPortfolioId || portfolio._id || 'new'}/edit`)}
                      >
                        Edit
                      </button>
                      {(String(portfolio.status || 'draft').toLowerCase() === 'draft') ? (
                        <button
                          className="portfolio-btn secondary"
                          type="button"
                          title="Delete draft"
                          aria-label="Delete draft"
                          disabled={deletingId === String(portfolio._id || portfolio.id || '')}
                          onClick={() => handleDeleteDraft(portfolio)}
                          style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 6 }}
                        >
                          <Trash2 size={16} />
                          Delete
                        </button>
                      ) : null}
                    </div>
                  </div>
                </article>
              ))
            ) : (
              <div className="empty-state">
                <div className="empty-icon">📁</div>
                <h3>No portfolios created yet</h3>
                <p>Use Quick Create to add your first showcase and start tracking analytics immediately.</p>
              </div>
            ))}
          </div>
        </section>
      </main>
    </div>
  );
}
