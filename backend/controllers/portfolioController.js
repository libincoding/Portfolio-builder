import Portfolio from '../models/Portfolio.js';
import User from '../models/User.js';

const safeText = (value) => {
  if (value == null) return '';
  return String(value).trim();
};

const normalizeItems = (value) => {
  if (!Array.isArray(value)) return [];
  return value.map((item) => ({
    kind: safeText(item?.kind),
    title: safeText(item?.title),
    url: safeText(item?.url),
    tech: Array.isArray(item?.tech) ? item.tech.map((entry) => safeText(entry)).filter(Boolean) : [],
    description: safeText(item?.description),
  }));
};

const buildPortfolioPayload = (body = {}, { requireTitle = false } = {}) => {
  const title = safeText(body.title);
  const description = safeText(body.description);
  const builderPortfolioId = safeText(body.builderPortfolioId);
  const rawStatus = safeText(body.status).toLowerCase();
  const status = rawStatus === 'published' ? 'published' : 'draft';
  const views = Number(body.views);
  const visitors = Number(body.visitors);

  const payload = {
    status,
    items: normalizeItems(body.items),
  };

  if (body.data && typeof body.data === 'object') payload.data = body.data;

  if (builderPortfolioId) payload.builderPortfolioId = builderPortfolioId;
  if (title || requireTitle) payload.title = title || 'Untitled Portfolio';
  if (description) payload.description = description;
  if (Number.isFinite(views)) payload.views = Math.max(0, views);
  if (Number.isFinite(visitors)) payload.visitors = Math.max(0, visitors);

  return payload;
};

export const getAll = async (req, res, next) => {
  try {
    const items = await Portfolio.find({ $or: [{ user: req.userId }, { userId: req.userId }] }).sort({ updatedAt: -1, createdAt: -1 });
    res.json(items);
  } catch (err) { next(err); }
};

export const createOne = async (req, res, next) => {
  try {
    const payload = buildPortfolioPayload(req.body, { requireTitle: true });

    if (payload.builderPortfolioId) {
      const existing = await Portfolio.findOne({ $or: [{ user: req.userId }, { userId: req.userId }], builderPortfolioId: payload.builderPortfolioId });
      if (existing) {
        existing.title = payload.title || existing.title;
        existing.description = payload.description || existing.description;
        if (payload.data && typeof payload.data === 'object') existing.data = payload.data;
        existing.status = payload.status || existing.status;
        if (payload.views !== undefined) existing.views = payload.views;
        if (payload.visitors !== undefined) existing.visitors = payload.visitors;
        if (Array.isArray(payload.items)) existing.items = payload.items;
        if (!existing.userId) existing.userId = req.userId;
        if (!existing.user) existing.user = req.userId;
        await existing.save();
        res.json(existing);
        return;
      }
    }

    const item = await Portfolio.create({ ...payload, user: req.userId, userId: req.userId });
    res.status(201).json(item);
  } catch (err) { next(err); }
};

export const updateOne = async (req, res, next) => {
  try {
    const payload = buildPortfolioPayload(req.body);
    const item = await Portfolio.findOneAndUpdate(
      { _id: req.params.id, $or: [{ user: req.userId }, { userId: req.userId }] },
      { $set: payload },
      { new: true, runValidators: true }
    );

    if (!item) {
      res.status(404);
      throw new Error('Portfolio not found');
    }

    res.json(item);
  } catch (err) {
    next(err);
  }
};

export const deleteOne = async (req, res, next) => {
  try {
    const item = await Portfolio.findOneAndDelete({
      _id: req.params.id,
      $or: [{ user: req.userId }, { userId: req.userId }],
    });

    if (!item) {
      res.status(404);
      throw new Error('Portfolio not found');
    }

    await User.findByIdAndUpdate(req.userId, { $inc: { portfolioCount: -1 } });
    res.status(204).end();
  } catch (err) {
    next(err);
  }
};

export const savePortfolio = async (req, res, next) => {
  try {
    const body = req.body || {};

    const portfolioData = body.portfolioData && typeof body.portfolioData === 'object'
      ? body.portfolioData
      : body.data && typeof body.data === 'object'
        ? body.data
        : {};

    const title = safeText(body.title || portfolioData.title) || 'Untitled Portfolio';
    const timestampRaw = safeText(body.timestamp);
    const createdAt = timestampRaw ? new Date(timestampRaw) : new Date();
    const safeCreatedAt = Number.isNaN(createdAt.getTime()) ? new Date() : createdAt;

    const item = await Portfolio.create({
      user: req.userId,
      userId: req.userId,
      title,
      data: portfolioData,
      createdAt: safeCreatedAt,
      status: safeText(body.status).toLowerCase() === 'published' ? 'published' : 'draft',
      items: normalizeItems(body.items),
      description: safeText(body.description),
      builderPortfolioId: safeText(body.builderPortfolioId),
    });

    await User.findByIdAndUpdate(req.userId, { $inc: { portfolioCount: 1 } });

    res.status(201).json({
      success: true,
      message: 'Portfolio saved successfully',
      portfolio: item,
    });
  } catch (err) {
    next(err);
  }
};

export const getUserPortfolios = async (req, res, next) => {
  try {
    const requestedUserId = safeText(req.params.userId);
    if (!requestedUserId) {
      res.status(400);
      throw new Error('User id is required.');
    }

    // Always scope to authenticated user to avoid client-side id format mismatches.
    const effectiveUserId = String(req.userId);

    const [items, user] = await Promise.all([
      Portfolio.find({ $or: [{ user: effectiveUserId }, { userId: effectiveUserId }] }).sort({ createdAt: -1, updatedAt: -1 }),
      User.findById(effectiveUserId).select('portfolioCount'),
    ]);

    res.json({
      success: true,
      total: items.length,
      portfolioCount: Number(user?.portfolioCount ?? items.length),
      portfolios: items,
    });
  } catch (err) {
    next(err);
  }
};
