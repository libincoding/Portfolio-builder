import crypto from 'crypto';
import mongoose from 'mongoose';
import { getProfessionRuleSet } from './keywordRules.js';
import AnalyzerResult from './analyzerModel.js';

const stripControlChars = (s) => s.replace(/[\u0000-\u001F\u007F]/g, ' ');

const stripHtml = (s) => s.replace(/<[^>]*>/g, ' ');

export const sanitizeExtractedText = (text) => {
  const s = typeof text === 'string' ? text : '';
  return stripHtml(stripControlChars(s)).replace(/\s+/g, ' ').trim();
};

const normalizeForSearch = (s) => sanitizeExtractedText(s).toLowerCase();

const hasPattern = (haystack, pattern) => {
  const p = String(pattern || '').toLowerCase().trim();
  if (!p) return false;
  const escaped = p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const re = new RegExp(`\\b${escaped}\\b`, 'i');
  return re.test(haystack);
};

export const analyzeText = ({ professionId, extractedText, parseWarnings = [], fileMeta = null }) => {
  const rules = getProfessionRuleSet(professionId);
  if (!rules) {
    const err = new Error('Invalid profession');
    err.statusCode = 400;
    throw err;
  }

  const normalizedText = normalizeForSearch(extractedText);
  const matched = [];
  const missing = [];
  const suggestions = [];

  for (const rule of rules) {
    const patterns = Array.isArray(rule.patterns) && rule.patterns.length ? rule.patterns : [rule.keyword];
    const isMatch = patterns.some((p) => hasPattern(normalizedText, p));
    if (isMatch) matched.push({ keyword: rule.keyword, weight: rule.weight });
    else {
      missing.push({ keyword: rule.keyword, weight: rule.weight });
      if (rule.suggestion) suggestions.push(rule.suggestion);
    }
  }

  const matchedScore = matched.reduce((sum, m) => sum + (Number(m.weight) || 0), 0);
  const score = Math.max(0, Math.min(100, matchedScore));

  const tips = [];
  if (normalizedText.length < 200) tips.push('Add more descriptive text (roles, impact, outcomes, links).');
  if (missing.length >= Math.ceil(rules.length * 0.5)) tips.push('Add missing core sections and keywords aligned to the selected profession.');
  if (!matched.some((m) => m.keyword.toLowerCase() === 'projects')) tips.push('Add projects with measurable outcomes and links.');

  const fileQualityWarnings = [];
  for (const w of parseWarnings) fileQualityWarnings.push(w);
  if (normalizedText.length === 0) fileQualityWarnings.push('No extractable text found. Use a text-based PDF/PPTX or wait for OCR support.');
  if (fileMeta?.pages && fileMeta.pages > 30) fileQualityWarnings.push('Large PDF detected; consider condensing for recruiter readability.');

  const fingerprint = crypto.createHash('sha256').update(normalizedText.slice(0, 2000)).digest('hex');

  return {
    profession: professionId,
    score,
    matchedKeywords: matched,
    missingKeywords: missing.sort((a, b) => (b.weight || 0) - (a.weight || 0)),
    suggestions: suggestions.slice(0, 12),
    improvementTips: tips.slice(0, 8),
    fileQualityWarnings: fileQualityWarnings.slice(0, 8),
    meta: fileMeta || {},
    fingerprint,
  };
};

export const deleteAnalyzerHistoryItem = async ({ id, userId }) => {
  const itemId = String(id || '').trim();
  if (!itemId || !mongoose.Types.ObjectId.isValid(itemId)) {
    const err = new Error('Invalid history id');
    err.statusCode = 400;
    throw err;
  }
  const uid = String(userId || '').trim();
  if (!uid) {
    const err = new Error('Unauthorized');
    err.statusCode = 401;
    throw err;
  }

  const deleted = await AnalyzerResult.findOneAndDelete({ _id: itemId, userId: uid }).select('_id').lean();
  return Boolean(deleted);
};
