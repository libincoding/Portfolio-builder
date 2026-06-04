import { apiRequest } from './apiClient.js';

const normalizeProject = (item) => {
  if (!item || typeof item !== 'object') return null;
  return {
    id: String(item._id || item.id || ''),
    title: String(item.title || ''),
    description: String(item.description || ''),
    duration: String(item.duration || ''),
    technologies: Array.isArray(item.technologies) ? item.technologies.map((tech) => String(tech || '').trim()).filter(Boolean) : [],
    status: ['completed', 'in-progress', 'needs-attention'].includes(String(item.status || '').trim())
      ? String(item.status || '').trim()
      : 'needs-attention',
    githubUrl: String(item.githubUrl || ''),
    liveUrl: String(item.liveUrl || ''),
  };
};

const buildPayload = (project = {}) => ({
  title: String(project.title || '').trim(),
  description: String(project.description || '').trim(),
  duration: String(project.duration || '').trim(),
  technologies: Array.isArray(project.technologies) ? project.technologies.map((tech) => String(tech || '').trim()).filter(Boolean) : [],
  status: ['completed', 'in-progress', 'needs-attention'].includes(String(project.status || '').trim())
    ? String(project.status || '').trim()
    : 'needs-attention',
  githubUrl: String(project.githubUrl || '').trim(),
  liveUrl: String(project.liveUrl || '').trim(),
});

export const getProjects = async () => {
  const data = await apiRequest('/api/projects', { method: 'GET' }, { auth: true });
  if (!Array.isArray(data)) return [];
  return data.map(normalizeProject).filter(Boolean);
};

export const createProject = async (project) => {
  const data = await apiRequest(
    '/api/projects',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(buildPayload(project)),
    },
    { auth: true }
  );
  return normalizeProject(data);
};

export const updateProject = async (id, project) => {
  const safeId = encodeURIComponent(String(id || '').trim());
  const data = await apiRequest(
    `/api/projects/${safeId}`,
    {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(buildPayload(project)),
    },
    { auth: true }
  );
  return normalizeProject(data);
};

export const deleteProject = async (id) => {
  const safeId = encodeURIComponent(String(id || '').trim());
  return apiRequest(`/api/projects/${safeId}`, { method: 'DELETE' }, { auth: true });
};
