import Project from '../models/Project.js';

const safeText = (value) => {
  if (value == null) return '';
  return String(value).trim();
};

const normalizeTechnologies = (value) => {
  if (!Array.isArray(value)) return [];
  return value.map((entry) => safeText(entry)).filter(Boolean);
};

const buildProjectPayload = (body = {}, { requireTitle = false } = {}) => {
  const title = safeText(body.title);
  const description = safeText(body.description);
  const duration = safeText(body.duration);
  const githubUrl = safeText(body.githubUrl);
  const liveUrl = safeText(body.liveUrl);
  const rawStatus = safeText(body.status).toLowerCase();
  const status = ['completed', 'in-progress', 'needs-attention'].includes(rawStatus)
    ? rawStatus
    : 'needs-attention';

  const payload = {
    status,
    technologies: normalizeTechnologies(body.technologies),
  };

  if (title || requireTitle) payload.title = title || 'Untitled Project';
  if (description) payload.description = description;
  if (duration) payload.duration = duration;
  if (githubUrl) payload.githubUrl = githubUrl;
  if (liveUrl) payload.liveUrl = liveUrl;

  return payload;
};

export const getProjects = async (req, res, next) => {
  try {
    const items = await Project.find({ userId: req.userId }).sort({ updatedAt: -1, createdAt: -1 });
    res.json(items);
  } catch (err) {
    next(err);
  }
};

export const createProject = async (req, res, next) => {
  try {
    const payload = buildProjectPayload(req.body, { requireTitle: true });
    const item = await Project.create({ ...payload, userId: req.userId });
    res.status(201).json(item);
  } catch (err) {
    next(err);
  }
};

export const updateProject = async (req, res, next) => {
  try {
    const payload = buildProjectPayload(req.body);
    const item = await Project.findOneAndUpdate(
      { _id: req.params.id, userId: req.userId },
      { $set: payload },
      { new: true, runValidators: true }
    );

    if (!item) {
      res.status(404);
      throw new Error('Project not found');
    }

    res.json(item);
  } catch (err) {
    next(err);
  }
};

export const deleteProject = async (req, res, next) => {
  try {
    const item = await Project.findOneAndDelete({ _id: req.params.id, userId: req.userId });
    if (!item) {
      res.status(404);
      throw new Error('Project not found');
    }
    res.status(204).end();
  } catch (err) {
    next(err);
  }
};
