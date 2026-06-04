import User from '../models/User.js';

const escapeHtml = (value) => {
  const s = String(value ?? '');
  return s
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
};

const cleanText = (value, { max = 500, multiline = false } = {}) => {
  if (typeof value !== 'string') return '';
  const raw = multiline ? value : value.replaceAll(/\r?\n/g, ' ');
  const trimmed = raw.trim();
  const sliced = trimmed.length > max ? trimmed.slice(0, max) : trimmed;
  return escapeHtml(sliced);
};

const cleanUrl = (value, { max = 400 } = {}) => {
  if (typeof value !== 'string') return '';
  const trimmed = value.trim();
  if (!trimmed) return '';
  const sliced = trimmed.length > max ? trimmed.slice(0, max) : trimmed;
  try {
    const url = new URL(sliced);
    const protocol = String(url.protocol || '').toLowerCase();
    if (protocol !== 'http:' && protocol !== 'https:') return '';
    return escapeHtml(url.toString());
  } catch {
    return '';
  }
};

export const getMe = async (req, res, next) => {
  try {
    const user = await User.findById(req.userId).select('-password');
    res.json(user);
  } catch (err) { next(err); }
};

export const updateMe = async (req, res, next) => {
  try {
    const { name, email, profileImage, bio, socialLinks, themePreference } = req.body || {};

    const updates = {};
    if (typeof name === 'string') {
      const trimmed = name.trim();
      if (trimmed.length < 2) {
        res.status(400);
        throw new Error('Name must be at least 2 characters.');
      }
      updates.name = escapeHtml(trimmed);
    }
    if (typeof email === 'string') {
      const trimmed = email.trim().toLowerCase();
      if (trimmed) updates.email = escapeHtml(trimmed);
    }

    if (typeof profileImage === 'string') {
      const cleaned = cleanUrl(profileImage) || cleanText(profileImage, { max: 500 });
      updates.profileImage = cleaned;
    }

    if (typeof bio === 'string') {
      updates.bio = cleanText(bio, { max: 300, multiline: true });
    }

    if (socialLinks && typeof socialLinks === 'object') {
      const next = {};
      if (typeof socialLinks.github === 'string') next.github = cleanUrl(socialLinks.github);
      if (typeof socialLinks.linkedin === 'string') next.linkedin = cleanUrl(socialLinks.linkedin);
      if (typeof socialLinks.website === 'string') next.website = cleanUrl(socialLinks.website);
      if (Object.keys(next).length) updates.socialLinks = next;
    }

    if (typeof themePreference === 'string') {
      const t = themePreference.trim().toLowerCase();
      if (t === 'light' || t === 'dark') updates.themePreference = t;
    }

    if (!Object.keys(updates).length) {
      res.status(400);
      throw new Error('No valid fields provided to update.');
    }

    const user = await User.findByIdAndUpdate(
      req.userId,
      { $set: updates },
      { new: true, runValidators: true, context: 'query' }
    ).select('-password');

    if (!user) {
      res.status(404);
      throw new Error('User not found.');
    }

    res.json(user);
  } catch (err) {
    // Handle duplicate email
    if (err?.code === 11000) {
      res.status(400);
      return next(new Error('That email is already in use.'));
    }
    next(err);
  }
};

export const uploadAvatar = async (req, res, next) => {
  try {
    const file = req.file;
    if (!file) {
      res.status(400);
      throw new Error('File is required.');
    }

    const rel = `/uploads/profile/${escapeHtml(String(file.filename || '').trim())}`;
    const user = await User.findByIdAndUpdate(
      req.userId,
      { $set: { profileImage: rel } },
      { new: true, runValidators: true, context: 'query' }
    ).select('-password');

    if (!user) {
      res.status(404);
      throw new Error('User not found.');
    }

    res.json({ profileImage: user.profileImage || rel });
  } catch (err) {
    next(err);
  }
};
