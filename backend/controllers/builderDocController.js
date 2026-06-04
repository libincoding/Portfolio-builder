import BuilderDocument from '../models/BuilderDocument.js';
import BuilderSaveAttempt from '../models/BuilderSaveAttempt.js';

const safeString = (value) => {
  if (value == null) return '';
  return String(value);
};

const validateDoc = (doc) => {
  if (!doc || typeof doc !== 'object' || Array.isArray(doc)) return { ok: false, message: 'Invalid document payload' };
  if (!Array.isArray(doc.pages)) return { ok: false, message: 'Document pages must be an array' };
  return { ok: true, message: '' };
};

export const getBuilderDoc = async (req, res, next) => {
  try {
    const portfolioId = safeString(req.params?.portfolioId).trim();
    if (!portfolioId) {
      res.status(400);
      throw new Error('portfolioId is required');
    }
    const record = await BuilderDocument.findOne({ user: req.userId, portfolioId });
    if (!record) {
      res.status(404);
      throw new Error('Document not found');
    }
    res.json({
      portfolioId: record.portfolioId,
      doc: record.doc,
      clientUpdatedAt: record.clientUpdatedAt || '',
      serverRevision: record.serverRevision || 0,
      updatedAt: record.updatedAt,
      createdAt: record.createdAt,
    });
  } catch (err) {
    next(err);
  }
};

export const saveBuilderDoc = async (req, res, next) => {
  const requestId = safeString(req.requestId).trim();
  const portfolioId = safeString(req.params?.portfolioId).trim();
  const attempt = Number(req.body?.attempt);

  const payloadDoc = req.body?.doc ?? req.body?.document ?? null;
  const clientUpdatedAt = safeString(payloadDoc?.updatedAt).trim();

  const payloadBytes = (() => {
    try {
      return Buffer.byteLength(JSON.stringify(payloadDoc ?? null), 'utf8');
    } catch {
      return undefined;
    }
  })();

  try {
    if (!portfolioId) {
      res.status(400);
      throw new Error('portfolioId is required');
    }

    const validation = validateDoc(payloadDoc);
    if (!validation.ok) {
      res.status(400);
      throw new Error(validation.message);
    }

    const record = await BuilderDocument.findOneAndUpdate(
      { user: req.userId, portfolioId },
      {
        $set: {
          doc: payloadDoc,
          clientUpdatedAt: clientUpdatedAt || '',
        },
        $inc: { serverRevision: 1 },
      },
      { new: true, upsert: true, runValidators: false }
    );

    await BuilderSaveAttempt.create({
      user: req.userId,
      portfolioId,
      requestId: requestId || undefined,
      status: 'success',
      clientUpdatedAt: clientUpdatedAt || undefined,
      payloadBytes,
      attempt: Number.isFinite(attempt) ? attempt : undefined,
    });

    res.json({
      ok: true,
      requestId: requestId || undefined,
      portfolioId,
      serverRevision: record.serverRevision || 0,
      savedAt: record.updatedAt,
      clientUpdatedAt: record.clientUpdatedAt || '',
    });
  } catch (err) {
    try {
      await BuilderSaveAttempt.create({
        user: req.userId,
        portfolioId: portfolioId || 'unknown',
        requestId: requestId || undefined,
        status: 'failure',
        clientUpdatedAt: clientUpdatedAt || undefined,
        payloadBytes,
        attempt: Number.isFinite(attempt) ? attempt : undefined,
        errorMessage: safeString(err?.message).slice(0, 500) || 'Save failed',
        errorCode: safeString(err?.code).slice(0, 80) || undefined,
      });
    } catch {
      void 0;
    }
    next(err);
  }
};

export const getBuilderDocAudit = async (req, res, next) => {
  try {
    const portfolioId = safeString(req.params?.portfolioId).trim();
    if (!portfolioId) {
      res.status(400);
      throw new Error('portfolioId is required');
    }
    const limit = Math.max(1, Math.min(100, Number(req.query?.limit) || 50));
    const items = await BuilderSaveAttempt.find({ user: req.userId, portfolioId })
      .sort({ createdAt: -1 })
      .limit(limit)
      .select('status requestId clientUpdatedAt payloadBytes attempt errorMessage errorCode createdAt');

    res.json({
      portfolioId,
      items,
    });
  } catch (err) {
    next(err);
  }
};
