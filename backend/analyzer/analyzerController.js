import fs from 'fs/promises';
import path from 'path';
import AnalyzerResult from './analyzerModel.js';
import { analyzeText, deleteAnalyzerHistoryItem, sanitizeExtractedText } from './analyzerService.js';
import { parseImageFilePhase2Stub, parsePdfFile, parsePptxFile } from './fileParser.js';
import { PROFESSIONS } from './keywordRules.js';

const shouldAutoDelete = () => {
  const v = String(process.env.ANALYZER_AUTO_DELETE || 'true').toLowerCase();
  return v !== 'false' && v !== '0' && v !== 'no';
};

const isAllowedProfession = (id) => PROFESSIONS.some((p) => p.id === id);

const safeUnlink = async (p) => {
  try {
    await fs.unlink(p);
  } catch {}
};

export const analyzePortfolio = async (req, res, next) => {
  const uploaded = req.file;
  const professionId = String(req.body?.profession || '').trim();

  if (!professionId || !isAllowedProfession(professionId)) {
    res.status(400);
    return next(new Error('Invalid profession'));
  }
  if (!uploaded) {
    res.status(400);
    return next(new Error('File is required'));
  }

  const fullPath = uploaded.path;
  const ext = path.extname(uploaded.originalname || '').toLowerCase();
  const mime = String(uploaded.mimetype || '').toLowerCase();

  try {
    let parsed;
    if (mime === 'application/pdf' || ext === '.pdf') parsed = await parsePdfFile(fullPath);
    else if (mime === 'application/vnd.openxmlformats-officedocument.presentationml.presentation' || ext === '.pptx')
      parsed = await parsePptxFile(fullPath);
    else if (mime.startsWith('image/') || ['.png', '.jpg', '.jpeg'].includes(ext)) parsed = await parseImageFilePhase2Stub();
    else {
      res.status(400);
      throw new Error('Unsupported file type');
    }

    const cleanText = sanitizeExtractedText(parsed.text || '');
    const analysis = analyzeText({
      professionId,
      extractedText: cleanText,
      parseWarnings: parsed.warnings || [],
      fileMeta: parsed.meta || null,
    });

    const doc = await AnalyzerResult.create({
      userId: req.userId,
      profession: analysis.profession,
      score: analysis.score,
      matchedKeywords: analysis.matchedKeywords,
      missingKeywords: analysis.missingKeywords,
      suggestions: analysis.suggestions,
      improvementTips: analysis.improvementTips,
      fileQualityWarnings: analysis.fileQualityWarnings,
      fileName: uploaded.filename,
      originalFileName: uploaded.originalname,
      fingerprint: analysis.fingerprint,
    });

    if (shouldAutoDelete()) await safeUnlink(fullPath);

    return res.json({
      id: doc._id,
      profession: doc.profession,
      score: doc.score,
      matchedKeywords: doc.matchedKeywords,
      missingKeywords: doc.missingKeywords,
      suggestions: doc.suggestions,
      improvementTips: doc.improvementTips,
      fileQualityWarnings: doc.fileQualityWarnings,
      fileName: doc.originalFileName,
      createdAt: doc.createdAt,
    });
  } catch (err) {
    if (shouldAutoDelete()) await safeUnlink(fullPath);
    console.error('[analyzer] analyze error:', err?.message || err);
    return next(err);
  }
};

export const getAnalyzerHistory = async (req, res, next) => {
  try {
    const limit = Math.max(1, Math.min(50, Number(req.query?.limit || 20)));
    const items = await AnalyzerResult.find({ userId: req.userId })
      .sort({ createdAt: -1 })
      .limit(limit)
      .select(
        '_id profession score matchedKeywords missingKeywords suggestions improvementTips fileQualityWarnings originalFileName createdAt'
      )
      .lean();

    return res.json(
      items.map((d) => ({
        id: d._id,
        profession: d.profession,
        score: d.score,
        matchedKeywords: d.matchedKeywords || [],
        missingKeywords: d.missingKeywords || [],
        suggestions: d.suggestions || [],
        improvementTips: d.improvementTips || [],
        fileQualityWarnings: d.fileQualityWarnings || [],
        fileName: d.originalFileName,
        createdAt: d.createdAt,
      }))
    );
  } catch (err) {
    console.error('[analyzer] history error:', err?.message || err);
    return next(err);
  }
};

export const deleteAnalyzerHistory = async (req, res, next) => {
  try {
    const id = String(req.params?.id || '').trim();
    const ok = await deleteAnalyzerHistoryItem({ id, userId: req.userId });
    if (!ok) {
      res.status(404);
      return next(new Error('History item not found'));
    }
    return res.status(200).json({ ok: true, id });
  } catch (err) {
    if (err?.statusCode) res.status(err.statusCode);
    return next(err);
  }
};
