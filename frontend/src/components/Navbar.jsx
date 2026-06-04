import { Link, useLocation } from 'react-router-dom';
import { getStorageNamespace, scopedKey } from '../utils/storageScope.js';

export default function Navbar() {
  const location = useLocation();

  const profileImage = (() => {
    try {
      const namespace = getStorageNamespace();
      const raw = window?.localStorage?.getItem(scopedKey('portfolioBuilder:profile:v1', namespace));
      if (!raw) return '';
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === 'object' ? parsed.profileImage || '' : '';
    } catch {
      return '';
    }
  })();

  const isActive = (path) => location.pathname === path;

  return (
    <nav className="navbar">
      <div className="navbar-brand">
        <Link to="/dashboard" className="brand-link">
          <div className="brand-logo">🎨</div>
          <span className="brand-text">Portfolio Builder</span>
        </Link>
      </div>

      <div className="navbar-menu">
        <Link
          to="/dashboard"
          className={`nav-item ${isActive('/dashboard') ? 'active' : ''}`}
        >
          Dashboard
        </Link>
        <Link
          to="/projects"
          className={`nav-item ${isActive('/projects') ? 'active' : ''}`}
        >
          Projects
        </Link>
        <Link
          to="/quick-create"
          className={`nav-item ${isActive('/quick-create') ? 'active' : ''}`}
        >
          Quick Create
        </Link>
      </div>

      <div className="navbar-user">
        <div className="user-avatar">
          {profileImage ? (
            <img
              src={profileImage}
              alt="Profile"
              style={{ width: 34, height: 34, borderRadius: 999, objectFit: 'cover' }}
            />
          ) : (
            '👤'
          )}
        </div>
      </div>
    </nav>
  );
}
