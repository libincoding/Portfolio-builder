import multer from 'multer';
import crypto from 'crypto';
import path from 'path';
import fs from 'fs/promises';

const PROFILE_UPLOAD_DIR = path.join(process.cwd(), 'uploads', 'profile');

const ensureProfileUploadDir = async () => {
  await fs.mkdir(PROFILE_UPLOAD_DIR, { recursive: true });
};

const profileAvatarStorage = multer.diskStorage({
  destination: async (_req, _file, cb) => {
    try {
      await ensureProfileUploadDir();
      cb(null, PROFILE_UPLOAD_DIR);
    } catch (err) {
      cb(err);
    }
  },
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase();
    const hash = crypto
      .createHash('sha256')
      .update(`${Date.now()}-${crypto.randomUUID()}-${file.originalname}`)
      .digest('hex');
    cb(null, `${hash}${ext}`);
  },
});

const allowedAvatarMime = new Set(['image/png', 'image/jpeg', 'image/webp']);

export const uploadProfileAvatar = multer({
  storage: profileAvatarStorage,
  limits: { fileSize: 2 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const ok = allowedAvatarMime.has(String(file.mimetype || '').toLowerCase());
    cb(ok ? null : new Error('Invalid file type'), ok);
  },
});

