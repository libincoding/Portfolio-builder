import { Router } from 'express';
import multer from 'multer';
import crypto from 'crypto';
import path from 'path';
import fs from 'fs/promises';
import { analyzerProtect } from './analyzerAuth.js';
import { analyzePortfolio, deleteAnalyzerHistory, getAnalyzerHistory } from './analyzerController.js';

const router = Router();

const UPLOAD_DIR = path.join(process.cwd(), 'uploads', 'analyzer');

const ensureUploadDir = async () => {
  await fs.mkdir(UPLOAD_DIR, { recursive: true });
};

const storage = multer.diskStorage({
  destination: async (req, file, cb) => {
    try {
      await ensureUploadDir();
      cb(null, UPLOAD_DIR);
    } catch (err) {
      cb(err);
    }
  },
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase();
    const hash = crypto.createHash('sha256').update(`${Date.now()}-${crypto.randomUUID()}-${file.originalname}`).digest('hex');
    cb(null, `${hash}${ext}`);
  },
});

const allowedMime = new Set([
  'application/pdf',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  'image/png',
  'image/jpeg',
]);

const upload = multer({
  storage,
  limits: { fileSize: 75 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const ok = allowedMime.has(String(file.mimetype || '').toLowerCase());
    cb(ok ? null : new Error('Invalid file type'), ok);
  },
});

router.post('/analyze', analyzerProtect, upload.single('file'), analyzePortfolio);
router.get('/history', analyzerProtect, getAnalyzerHistory);
router.delete('/history/:id', analyzerProtect, deleteAnalyzerHistory);

router.use((err, req, res, next) => {
  if (err && (err.name === 'MulterError' || err.message === 'Invalid file type')) {
    res.status(400);
  }
  return next(err);
});

export default router;
