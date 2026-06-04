import { Router } from 'express';
import { getMe, updateMe, uploadAvatar } from '../controllers/userController.js';
import { protect } from '../middleware/authMiddleware.js';
import { uploadProfileAvatar } from '../middleware/upload.js';

const router = Router();
router.get('/me', protect, getMe);
router.put('/me', protect, updateMe);
router.post('/upload-avatar', protect, uploadProfileAvatar.single('avatar'), uploadAvatar);

router.use((err, req, res, next) => {
  if (err && (err.name === 'MulterError' || err.message === 'Invalid file type')) {
    res.status(400);
  }
  return next(err);
});
export default router;
