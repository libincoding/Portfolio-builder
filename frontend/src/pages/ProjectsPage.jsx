import React, { useEffect, useMemo, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import '../styles/projects-dashboard.css';
import '../styles/modern-dashboard.css';
import { normalizeExternalUrl } from '../utils/url.js';
import '../components/GradientText.css';
import Sidebar from '../components/Sidebar';
import { createProject, deleteProject, getProjects, updateProject } from '../services/projectService.js';
import { getStorageNamespace, scopedKey } from '../utils/storageScope.js';

const STATUS_FILTERS = [
  { label: 'All Projects', value: 'all' },
  { label: 'Completed', value: 'completed' },
  { label: 'In Progress', value: 'in-progress' },
  { label: 'Needs Attention', value: 'needs-attention' },
];

const ProjectsPage = () => {
  const namespace = useMemo(() => getStorageNamespace(), []);
  const STORAGE_KEYS = useMemo(
    () => ({
      profile: scopedKey('portfolioBuilder:profile:v1', namespace),
      legacyProfile: 'portfolioBuilderProfile',
    }),
    [namespace]
  );
  const _location = useLocation();

  const [activeTab, setActiveTab] = useState('projects');
  const [_headerNav, _setHeaderNav] = useState('Projects');
  const [userDetails, setUserDetails] = useState({
    name: 'Jordan Willis',
    email: 'jordan@builder.dev',
    title: 'Product Designer & Developer',
    bio: 'I craft immersive portfolio experiences with clean code, compelling copy, and delightful interactions.',
    location: 'San Francisco, CA',
    website: 'https://jordanwillis.dev'
  });

  const [projects, setProjects] = useState([]);

  const [statusFilter, setStatusFilter] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [saveMessage, setSaveMessage] = useState('');
  const [projectsLoading, setProjectsLoading] = useState(true);
  const [projectsError, setProjectsError] = useState('');

  const getEmptyProjectDraft = () => ({
    title: '',
    description: '',
    duration: '',
    technologies: '',
    status: 'needs-attention',
    githubUrl: '',
    liveUrl: ''
  });

  const [showAddProjectForm, setShowAddProjectForm] = useState(false);
  const [newProjectDraft, setNewProjectDraft] = useState(getEmptyProjectDraft());

  const openNewProjectForm = () => {
    setShowAddProjectForm(true);
    setNewProjectDraft(getEmptyProjectDraft());
  };

  const handleNewProjectDraftChange = (field, value) => {
    setNewProjectDraft((prev) => ({ ...prev, [field]: value }));
  };

  const clearNewProjectForm = () => {
    setNewProjectDraft(getEmptyProjectDraft());
    setShowAddProjectForm(false);
  };

  const projectStats = useMemo(() => {
    const completed = projects.filter(project => project.status === 'completed').length;
    const inProgress = projects.filter(project => project.status === 'in-progress').length;
    return {
      total: projects.length,
      completed,
      inProgress,
      active: projects.filter(project => project.status !== 'completed').length
    };
  }, [projects]);

  const handleUserDetailsChange = (field, value) => {
    setUserDetails(prev => ({ ...prev, [field]: value }));
  };

  const handleProjectChange = (id, field, value) => {
    setProjects(prev => prev.map(project => project.id === id ? { ...project, [field]: value } : project));
  };

  const removeProject = async (id) => {
    const safeId = String(id || '').trim();
    if (!safeId) return;
    try {
      await deleteProject(safeId);
      setProjects((prev) => prev.filter((project) => String(project.id) !== safeId));
      showSavedMessage('Project removed');
    } catch (error) {
      console.warn('Unable to remove project', error);
      showSavedMessage('Failed to remove project');
    }
  };

  const filteredProjects = useMemo(() => {
    const normalizedSearch = searchQuery.trim().toLowerCase();
    return projects.filter((project) => {
      const matchesFilter = statusFilter === 'all' || project.status === statusFilter;
      if (!normalizedSearch) return matchesFilter;
      const matchesSearch = project.title.toLowerCase().includes(normalizedSearch) ||
        project.description.toLowerCase().includes(normalizedSearch);
      return matchesFilter && matchesSearch;
    });
  }, [projects, statusFilter, searchQuery]);

  useEffect(() => {
    let cancelled = false;

    const loadProjects = async () => {
      setProjectsLoading(true);
      setProjectsError('');
      try {
        const rows = await getProjects();
        if (cancelled) return;
        setProjects(rows);
      } catch (error) {
        if (cancelled) return;
        console.warn('Unable to fetch user projects', error);
        setProjects([]);
        setProjectsError('Unable to load your projects right now.');
      } finally {
        if (!cancelled) setProjectsLoading(false);
      }
    };

    loadProjects();

    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    const readWithFallback = (primaryKey, legacyKey) => {
      const primary = localStorage.getItem(primaryKey);
      if (primary) return primary;
      // Only allow legacy fallback for guest sessions.
      if (namespace !== 'guest') return null;
      return localStorage.getItem(legacyKey);
    };

    const storedProfile = readWithFallback(
      STORAGE_KEYS.profile,
      STORAGE_KEYS.legacyProfile
    );
    if (storedProfile) {
      try {
        setUserDetails(JSON.parse(storedProfile));
      } catch (error) {
        console.warn('Invalid profile data in storage', error);
      }
    }
  }, [STORAGE_KEYS, namespace]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.profile, JSON.stringify(userDetails));
      if (namespace === 'guest') {
        localStorage.setItem(STORAGE_KEYS.legacyProfile, JSON.stringify(userDetails));
      }
    } catch (error) {
      console.warn('Unable to persist profile', error);
    }
  }, [userDetails, STORAGE_KEYS, namespace]);

  const showSavedMessage = (text) => {
    setSaveMessage(text);
    setTimeout(() => setSaveMessage(''), 3000);
  };

  const createProjectFromDraft = async () => {
    if (!newProjectDraft.title.trim()) {
      showSavedMessage('Enter a project name before saving.');
      return;
    }

    const technologies = newProjectDraft.technologies
      .split(',')
      .map((tech) => tech.trim())
      .filter(Boolean);

    try {
      const created = await createProject({
        title: newProjectDraft.title.trim(),
        description: newProjectDraft.description.trim(),
        duration: newProjectDraft.duration.trim() || 'TBD',
        technologies,
        status: newProjectDraft.status,
        githubUrl: newProjectDraft.githubUrl.trim(),
        liveUrl: newProjectDraft.liveUrl.trim(),
      });

      if (!created) throw new Error('Project was not created.');

      setProjects((prev) => [created, ...prev]);
      clearNewProjectForm();
      showSavedMessage('Project added');
    } catch (error) {
      console.warn('Unable to add project', error);
      showSavedMessage('Failed to add project');
    }
  };

  const persistProjects = async () => {
    try {
      const updatedRows = await Promise.all(
        projects.map((project) =>
          updateProject(project.id, {
            title: project.title,
            description: project.description,
            duration: project.duration,
            technologies: Array.isArray(project.technologies) ? project.technologies : [],
            status: project.status,
            githubUrl: project.githubUrl,
            liveUrl: project.liveUrl,
          })
        )
      );
      setProjects(updatedRows.filter(Boolean));
      showSavedMessage('Projects saved');
    } catch (error) {
      console.warn('Unable to save projects', error);
      showSavedMessage('Failed to save projects');
    }
  };

  const handleSaveProfile = () => {
    localStorage.setItem(STORAGE_KEYS.profile, JSON.stringify(userDetails));
    if (namespace === 'guest') {
      localStorage.setItem(STORAGE_KEYS.legacyProfile, JSON.stringify(userDetails));
    }
    showSavedMessage('Profile saved locally');
  };

  const handleCopyUrl = (value, label) => {
    if (!value) {
      showSavedMessage('Enter a URL before copying');
      return;
    }
    if (navigator?.clipboard?.writeText) {
      navigator.clipboard.writeText(value);
      showSavedMessage(`${label} copied`);
    } else {
      showSavedMessage('Clipboard not supported');
    }
  };

  const getProgressPercentage = (status) => {
    const map = {
      completed: 100,
      'in-progress': 68,
      'needs-attention': 42,
    };
    return map[status] || 32;
  };

  return (
    <div className="app-container">
      <Sidebar />
      <main className="main-content">
        <div className="page-content">
          {saveMessage && <div className="save-notice" role="status">{saveMessage}</div>}
          <div className="page-header projects-header">
            <div>
              <p className="eyebrow">Project Studio</p>
              <h1 className="page-title gradient-text">Build, organize, and polish your showcases</h1>
              <p className="page-subtitle animated-gradient-text">Live edit project narratives, highlight technology stacks, and keep your profile in sync with what you ship.</p>
            </div>
            <div className="hero-actions">
              <button className="btn btn-primary">Export Portfolio</button>
              <button className="btn btn-secondary">Sync with GitHub</button>
            </div>
          </div>

          <div className="hero-stats">
            {[{
              label: 'Total Projects',
              value: projectStats.total,
              helper: 'Active & archived work'
            }, {
              label: 'Completed',
              value: projectStats.completed,
              helper: 'Ready for public gallery'
            }, {
              label: 'In Progress',
              value: projectStats.inProgress,
              helper: 'Drafts & experiments'
            }, {
              label: 'Attention',
              value: projectStats.active,
              helper: 'Need updates or QA'
            }].map((stat) => (
              <div key={stat.label} className="stat-card compact">
                <div className="stat-label">{stat.label}</div>
                <div className="stat-value">{stat.value}</div>
                <div className="stat-helper">{stat.helper}</div>
              </div>
            ))}
          </div>

          <div className="tabs-container">
            <div className="tabs">
              {['projects', 'profile'].map(tab => (
                <button
                  key={tab}
                  className={`tab ${activeTab === tab ? 'active' : ''}`}
                  onClick={() => setActiveTab(tab)}
                >
                  {tab === 'projects' ? 'Projects' : 'Profile'}
                </button>
              ))}
            </div>

            <div className="tab-content">
              {activeTab === 'projects' && (
                <div className="projects-grid">
                  <div className="grid-header">
                    <div>
                      <h2>Your Projects</h2>
                      <p>Keep every release story organized for the next showcase.</p>
                    </div>
                    <div className="grid-header-actions">
                      <button className="btn btn-gradient" onClick={openNewProjectForm}>+ Add Project</button>
                      <button className="btn btn-outline" onClick={persistProjects}>Save Projects</button>
                    </div>
                  </div>

                  <div className="filter-bar">
                    <div className="filter-group">
                      {STATUS_FILTERS.map((filter) => (
                        <button
                          key={filter.value}
                          type="button"
                          className={`filter-btn ${statusFilter === filter.value ? 'active' : ''}`}
                          onClick={() => setStatusFilter(filter.value)}
                        >
                          {filter.label}
                        </button>
                      ))}
                    </div>
                    <div className="search-box">
                      <label htmlFor="project-search" className="sr-only">Search projects</label>
                      <input
                        id="project-search"
                        type="search"
                        placeholder="Search for a project"
                        value={searchQuery}
                        onChange={(event) => setSearchQuery(event.target.value)}
                        className="search-input"
                      />
                    </div>
                    <button type="button" className="btn btn-outline">Show Insights</button>
                  </div>

                  {showAddProjectForm && (
                    <div className="new-project-shell">
                      <div className="new-project-form card-surface glass-card">
                        <h3>Showcase a new project</h3>
                        <p>Fill in the essentials so your next release gets a spotlight card.</p>
                        <div className="form-grid">
                          <div className="form-group full-width">
                            <label>Project name</label>
                            <input
                              type="text"
                              value={newProjectDraft.title}
                              onChange={(e) => handleNewProjectDraftChange('title', e.target.value)}
                              placeholder="E.g. Design system refresh"
                            />
                          </div>
                          <div className="form-group">
                            <label>Duration</label>
                            <input
                              type="text"
                              value={newProjectDraft.duration}
                              onChange={(e) => handleNewProjectDraftChange('duration', e.target.value)}
                              placeholder="2 months"
                            />
                          </div>
                          <div className="form-group">
                            <label>Primary status</label>
                            <select
                              value={newProjectDraft.status}
                              onChange={(e) => handleNewProjectDraftChange('status', e.target.value)}
                            >
                              <option value="completed">Completed</option>
                              <option value="in-progress">In progress</option>
                              <option value="needs-attention">Needs attention</option>
                            </select>
                          </div>
                          <div className="form-group full-width">
                            <label>Technologies / Languages (comma separated)</label>
                            <input
                              type="text"
                              value={newProjectDraft.technologies}
                              onChange={(e) => handleNewProjectDraftChange('technologies', e.target.value)}
                              placeholder="React, TypeScript, GraphQL"
                            />
                          </div>
                          <div className="form-group full-width">
                            <label>Description</label>
                            <textarea
                              value={newProjectDraft.description}
                              onChange={(e) => handleNewProjectDraftChange('description', e.target.value)}
                              placeholder="Describe the impact, goals, or constraints."
                              rows="3"
                            />
                          </div>
                          <div className="form-group">
                            <label>GitHub URL</label>
                            <input
                              type="url"
                              value={newProjectDraft.githubUrl}
                              onChange={(e) => handleNewProjectDraftChange('githubUrl', e.target.value)}
                              placeholder="https://github.com/your-org/project"
                            />
                          </div>
                          <div className="form-group">
                            <label>Live demo URL</label>
                            <input
                              type="url"
                              value={newProjectDraft.liveUrl}
                              onChange={(e) => handleNewProjectDraftChange('liveUrl', e.target.value)}
                              placeholder="https://demo.yourproject.com"
                            />
                          </div>
                        </div>
                        <div className="profile-actions new-project-actions">
                          <button type="button" className="btn btn-gradient primary" onClick={createProjectFromDraft}>Add to showcase</button>
                          <button type="button" className="btn btn-outline secondary" onClick={clearNewProjectForm}>Cancel</button>
                        </div>
                      </div>
                    </div>
                  )}

                  <div className="project-stack">
                    {projectsLoading ? (
                      <div className="empty-state">
                        <div className="empty-icon">⏳</div>
                        <div className="empty-title">Loading your projects...</div>
                        <div className="empty-description">Please wait while we fetch your personal project list.</div>
                      </div>
                    ) : projectsError ? (
                      <div className="empty-state">
                        <div className="empty-icon">⚠️</div>
                        <div className="empty-title">Unable to load projects</div>
                        <div className="empty-description">{projectsError}</div>
                      </div>
                    ) : filteredProjects.length ? (
                      filteredProjects.map((project) => (
                        <div key={project.id} className="project-card accent">
                          <div className="project-thumbnail">
                            <div className="project-thumbnail-label">{project.status.replace('-', ' ')}</div>
                          </div>
                          <div className="quick-actions">
                            <button type="button" className="quick-action-btn">✏️</button>
                            <button type="button" className="quick-action-btn">⭐</button>
                          </div>
                          <div className="project-header">
                            <input
                              type="text"
                              value={project.title}
                              onChange={(e) => handleProjectChange(project.id, 'title', e.target.value)}
                              className="project-title-input"
                              placeholder="Project Title"
                            />
                            <span className={`status-pill ${project.status}`}>{project.status}</span>
                          </div>

                          <textarea
                            value={project.description}
                            onChange={(e) => handleProjectChange(project.id, 'description', e.target.value)}
                            className="project-description"
                            placeholder="Project description..."
                            rows="3"
                          />

                          <div className="project-progress">
                            <div
                              className="progress-fill"
                              style={{ width: `${getProgressPercentage(project.status)}%` }}
                            />
                          </div>

                          <div className="project-meta">
                            <div>
                              <p className="meta-label">Duration</p>
                              <p className="meta-value">{project.duration}</p>
                            </div>
                            <div>
                              <p className="meta-label">Tech stack</p>
                              <div className="tech-chip-row">
                                {project.technologies.map((tech) => (
                                  <span key={tech} className="tech-chip">{tech}</span>
                                ))}
                              </div>
                            </div>
                          </div>

                          <div className="github-integration">
                            <div className={`github-status ${project.status === 'in-progress' ? 'syncing' : ''}`}></div>
                            <span>
                              {project.githubUrl ? 'GitHub synced' : 'Connect GitHub'}
                            </span>
                            <button type="button" className="insight-action">Sync now</button>
                          </div>

                          <div className="project-links">
                            <div className="link-field">
                              <input
                                type="url"
                                value={project.githubUrl}
                                onChange={(e) => handleProjectChange(project.id, 'githubUrl', e.target.value)}
                                placeholder="GitHub URL"
                                className="link-input"
                              />
                              <button
                                type="button"
                                className="copy-btn"
                                onClick={() => handleCopyUrl(project.githubUrl, 'GitHub URL')}
                                aria-label="Copy GitHub URL"
                              >
                                📋
                              </button>
                            </div>
                            <div className="link-field">
                              <input
                                type="url"
                                value={project.liveUrl}
                                onChange={(e) => handleProjectChange(project.id, 'liveUrl', e.target.value)}
                                placeholder="Live Demo URL"
                                className="link-input"
                              />
                              <button
                                type="button"
                                className="copy-btn"
                                onClick={() => handleCopyUrl(project.liveUrl, 'Live URL')}
                                aria-label="Copy live demo URL"
                              >
                                📋
                              </button>
                            </div>
                          </div>

                          <div className="project-actions">
                            <button className="btn btn-text" onClick={() => removeProject(project.id)}>Remove</button>
                            <button className="btn btn-outline">Preview</button>
                          </div>
                        </div>
                      ))
                    ) : (
                      <div className="empty-state">
                        <div className="empty-icon">📦</div>
                        <div className="empty-title">No projects match that filter</div>
                        <div className="empty-description">Reset filters or add a new showcase to get back on track.</div>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {activeTab === 'profile' && (
                <div className="profile-grid">
                  <div className="profile-form card-surface">
                    <h2>Personal Snapshot</h2>
                    <div className="form-grid">
                      {[
                        { label: 'Full Name', field: 'name', type: 'text' },
                        { label: 'Email', field: 'email', type: 'email' },
                        { label: 'Professional Title', field: 'title', type: 'text' },
                        { label: 'Location', field: 'location', type: 'text' }
                      ].map(({ label, field, type }) => (
                        <div key={field} className="form-group">
                          <label>{label}</label>
                          <input
                            type={type}
                            value={userDetails[field]}
                            onChange={(e) => handleUserDetailsChange(field, e.target.value)}
                            placeholder={label}
                          />
                        </div>
                      ))}

                      <div className="form-group full-width">
                        <label>Website / Portfolio URL</label>
                        <input
                          type="url"
                          value={userDetails.website}
                          onChange={(e) => handleUserDetailsChange('website', e.target.value)}
                          placeholder="https://yourportfolio.com"
                        />
                      </div>

                      <div className="form-group full-width">
                        <label>Bio</label>
                        <textarea
                          value={userDetails.bio}
                          onChange={(e) => handleUserDetailsChange('bio', e.target.value)}
                          placeholder="Tell the world what makes you tick"
                          rows="4"
                        />
                      </div>
                    </div>
                    <div className="profile-actions">
                      <button className="btn btn-gradient" type="button" onClick={handleSaveProfile}>Save Profile</button>
                      <button className="btn btn-outline">Preview Landing</button>
                    </div>
                  </div>

                  <div className="profile-card card-surface">
                    <div className="card-headline">Live persona</div>
                    <p>{userDetails.bio}</p>
                    <div className="profile-meta">
                      <span>{userDetails.location}</span>
                      <span>{userDetails.title}</span>
                      {normalizeExternalUrl(userDetails.website) ? (
                        <a
                          href={normalizeExternalUrl(userDetails.website)}
                          target="_blank"
                          rel="noopener noreferrer"
                        >
                          {userDetails.website}
                        </a>
                      ) : null}
                    </div>
                    <div className="profile-tags">
                      {['Team Lead', 'UI/UX', 'Data Storytelling', 'API Design'].map((tag) => (
                        <span key={tag} className="tag-chip">{tag}</span>
                      ))}
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </main>
    </div>
  );
};

export default ProjectsPage;
