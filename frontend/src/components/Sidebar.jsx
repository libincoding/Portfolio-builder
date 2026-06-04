import React, { useState, useEffect, useMemo } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { LayoutDashboard, FolderKanban, User, LayoutTemplate, BarChart3, Sparkles, ShieldCheck } from 'lucide-react';
import useAuth from '../hooks/useAuth';
import { getMe } from '../services/userService';
import FeedbackModal from './FeedbackModal.jsx';
import { parseCsvList } from '../utils/validators.js';

const Sidebar = () => {
  const { user, logout } = useAuth();
  const [profile, setProfile] = useState(null);
  const [feedbackOpen, setFeedbackOpen] = useState(false);
  const navigate = useNavigate();
  const location = useLocation();

  const handleSignOut = () => {
    logout?.();
    navigate('/login');
  };

  useEffect(() => {
    const loadProfile = async () => {
      try {
        const me = await getMe();
        setProfile(me);
      } catch (error) {
        console.warn('Unable to fetch profile', error);
      }
    };
    loadProfile();
  }, []);



  const userDisplayName = profile?.name ?? user?.name ?? 'Guest User';
  const userEmailAddress = profile?.email ?? user?.email ?? 'connect@email.com';
  const adminEmails = useMemo(() => parseCsvList(import.meta.env.VITE_ADMIN_EMAILS), []);
  const isAdmin = Boolean(userEmailAddress && adminEmails.includes(userEmailAddress));

  const userInitials = useMemo(() => {
    const parts = userDisplayName.split(' ').filter(Boolean);
    if (parts.length === 0) return 'GU';
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
  }, [userDisplayName]);

  const navItems = [
    { label: 'Dashboard', to: '/dashboard', icon: LayoutDashboard },
    { label: 'Projects', to: '/projects', icon: FolderKanban },
    { label: 'Profile', to: '/profile', icon: User },
    { label: 'Templates', to: '/templates', icon: LayoutTemplate },
    { label: 'Analyzer', to: '/analyzer', icon: BarChart3 },
    { label: 'Create Portfolio', to: '/quick-create', icon: Sparkles },
    ...(isAdmin ? [{ label: 'Admin', to: '/admin', icon: ShieldCheck }] : []),
  ];

  return (
    <aside className="sidebar">
      <Link className="logo" to="/dashboard">
        <div className="logo-icon">PB</div>
        <div className="logo-text">
          <strong>Portfolio Builder</strong>
          <span className="logo-subtitle">Creative Canvas</span>
        </div>
      </Link>
      <ul className="nav-menu">
        {navItems.map((item) => (
          <li key={item.label}>
            <Link
              to={item.to}
              className={`nav-link ${location.pathname === item.to ? 'active' : ''}`}
            >
              {item.icon && <item.icon size={18} className="nav-icon" strokeWidth={1.75} />}
              <span className="nav-text">{item.label}</span>
            </Link>
          </li>
        ))}
      </ul>
      <div className="sidebar-footer">
        <div className="user-mini-profile">
          <div className="user-mini-avatar">
            {userInitials}
          </div>
          <div className="user-mini-info">
            <h4>{userDisplayName}</h4>
            <p>{userEmailAddress}</p>
          </div>
          <button
            className="logout-btn"
            type="button"
            onClick={() => setFeedbackOpen(true)}
            aria-label="Report a bug or request a feature"
            title="Feedback"
            style={{ marginRight: 8 }}
          >
            ✎
          </button>
          <button className="logout-btn" type="button" onClick={handleSignOut} aria-label="Sign out">
            ⏻
          </button>
        </div>
      </div>
      <FeedbackModal
        open={feedbackOpen}
        onClose={() => setFeedbackOpen(false)}
        defaultEmail={userEmailAddress}
        user={user}
      />
    </aside>
  );
};

export default Sidebar;
