import { lazy, Suspense, useMemo } from 'react';
import { BrowserRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import Login from './pages/Login.jsx';
import Register from './pages/Register.jsx';
import AuthCallback from './pages/AuthCallback.jsx';
import ProjectsPage from './pages/ProjectsPage.jsx';
import TermsPage from './pages/Terms.jsx';
import PrivacyPage from './pages/Privacy.jsx';
import TemplateSelector from './pages/TemplateSelector.jsx';
import PortfolioSettings from './pages/PortfolioSettings.jsx';
import EditProfile from './pages/EditProfile.jsx';
import AdminPanel from './pages/AdminPanel.jsx';
import useAuth from './hooks/useAuth.js';
import { parseCsvList } from './utils/validators.js';
import ErrorBoundary from './components/ui/ErrorBoundary.jsx';

const Dashboard = lazy(() => import('./pages/Dashboard.jsx'));
const PortfolioViewer = lazy(() => import('./pages/PortfolioViewer.jsx'));
const PreviewPortfolio = lazy(() => import('./pages/PreviewPortfolio.jsx'));
const PortfolioBuilderPage = lazy(() => import('./pages/PortfolioBuilderPage.jsx'));
const PortfolioVisualEditorPage = lazy(() => import('./pages/PortfolioVisualEditorPage.jsx'));
const PublicPortfolio = lazy(() => import('./pages/PublicPortfolio.jsx'));
const Analyzer = lazy(() => import('./pages/Analyzer.jsx'));

function PageLoader() {
  return (
    <div className="page-container" style={{ padding: 24 }}>
      <div className="card-surface" style={{ padding: 18 }}>
        Loading…
      </div>
    </div>
  );
}

function RequireAuth({ children }) {
  const { isAuthenticated, user, loading } = useAuth();
  const location = useLocation();
  const authed = Boolean(isAuthenticated || user);
  const isDev = Boolean(import.meta?.env?.DEV);
  const allowGuestEditor = isDev && /^\/portfolio\/[^/]+\/edit\/?$/.test(location.pathname);

  if (loading) return null;
  if (!authed && !allowGuestEditor) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }
  return children;
}

function RequireAdmin({ children }) {
  const { isAuthenticated, user, loading } = useAuth();
  const authed = Boolean(isAuthenticated || user);
  const adminEmails = useMemo(() => parseCsvList(import.meta.env.VITE_ADMIN_EMAILS), []);
  const isAdmin = Boolean(user?.email && adminEmails.includes(user.email));

  if (loading) return null;
  if (!authed) return <Navigate to="/login" replace />;
  if (!isAdmin) return <Navigate to="/dashboard" replace />;
  return children;
}

function PublicOnly({ children }) {
  const { isAuthenticated, user, loading } = useAuth();
  const authed = Boolean(isAuthenticated || user);
  if (loading) return null;
  if (authed) return <Navigate to="/dashboard" replace />;
  return children;
}

function RootRedirect() {
  const { isAuthenticated, user, loading } = useAuth();
  const authed = Boolean(isAuthenticated || user);
  if (loading) return null;
  return <Navigate to={authed ? '/dashboard' : '/login'} replace />;
}

function NotFoundRedirect() {
  const { isAuthenticated, user, loading } = useAuth();
  const authed = Boolean(isAuthenticated || user);
  if (loading) return null;
  return <Navigate to={authed ? '/dashboard' : '/login'} replace />;
}

function QuickCreateRedirect() {
  const id = useMemo(() => {
    const rand = Math.random().toString(36).slice(2, 9);
    return `portfolio_${Date.now()}_${rand}`;
  }, []);

  return <Navigate to={`/portfolio/${id}/edit`} replace />;
}

export default function App() {
  return (
    <BrowserRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
      <div className="app-shell">
        <Routes>
          <Route path="" element={<RootRedirect />} />
          <Route
            path="/login"
            element={
              <PublicOnly>
                <Login />
              </PublicOnly>
            }
          />
          <Route
            path="/register"
            element={
              <PublicOnly>
                <Register />
              </PublicOnly>
            }
          />
          <Route path="/auth/callback" element={<AuthCallback />} />
          <Route
            path="/quick-create"
            element={
              <RequireAuth>
                <QuickCreateRedirect />
              </RequireAuth>
            }
          />
          <Route
            path="/dashboard"
            element={
              <RequireAuth>
                <Suspense fallback={<PageLoader />}>
                  <ErrorBoundary>
                    <Dashboard />
                  </ErrorBoundary>
                </Suspense>
              </RequireAuth>
            }
          />
          <Route
            path="/projects"
            element={
              <RequireAuth>
                <ProjectsPage />
              </RequireAuth>
            }
          />
          <Route
            path="/templates"
            element={
              <RequireAuth>
                <TemplateSelector />
              </RequireAuth>
            }
          />
          <Route
            path="/analyzer"
            element={
              <RequireAuth>
                <Suspense fallback={<PageLoader />}>
                  <ErrorBoundary>
                    <Analyzer />
                  </ErrorBoundary>
                </Suspense>
              </RequireAuth>
            }
          />
          <Route path="/analytics" element={<Navigate to="/dashboard" replace />} />
          <Route
            path="/portfolio/:id/edit"
            element={
              <RequireAuth>
                <Suspense fallback={<PageLoader />}>
                  <ErrorBoundary>
                    <PortfolioBuilderPage />
                  </ErrorBoundary>
                </Suspense>
              </RequireAuth>
            }
          />
          <Route
            path="/portfolio/:id/visual-edit"
            element={
              <Suspense fallback={<PageLoader />}>
                <ErrorBoundary>
                  <PortfolioVisualEditorPage />
                </ErrorBoundary>
              </Suspense>
            }
          />
          <Route
            path="/portfolio/:id"
            element={
              <Suspense fallback={<PageLoader />}>
                <ErrorBoundary>
                  <PortfolioViewer />
                </ErrorBoundary>
              </Suspense>
            }
          />
          <Route
            path="/preview/:userId"
            element={
              <Suspense fallback={<PageLoader />}>
                <ErrorBoundary>
                  <PreviewPortfolio />
                </ErrorBoundary>
              </Suspense>
            }
          />
          <Route
            path="/portfolio/:id/preview"
            element={
              <Suspense fallback={<PageLoader />}>
                <ErrorBoundary>
                  <PreviewPortfolio />
                </ErrorBoundary>
              </Suspense>
            }
          />
          <Route
            path="/p/:id"
            element={
              <Suspense fallback={<PageLoader />}>
                <ErrorBoundary>
                  <PublicPortfolio />
                </ErrorBoundary>
              </Suspense>
            }
          />
          <Route
            path="/profile"
            element={
              <RequireAuth>
                <EditProfile />
              </RequireAuth>
            }
          />
          <Route
            path="/settings"
            element={
              <RequireAuth>
                <PortfolioSettings />
              </RequireAuth>
            }
          />
          <Route
            path="/admin"
            element={
              <RequireAdmin>
                <AdminPanel />
              </RequireAdmin>
            }
          />
          <Route path="/terms" element={<TermsPage />} />
          <Route path="/privacy" element={<PrivacyPage />} />
          <Route path="*" element={<NotFoundRedirect />} />
        </Routes>
      </div>
    </BrowserRouter>
  );
}
