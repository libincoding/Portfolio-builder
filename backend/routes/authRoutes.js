import { Router } from 'express';
import { register, login, googleLogin } from '../controllers/authController.js';
import { getAuthMetricsSnapshot, resetAuthMetrics } from '../middleware/authMiddleware.js';

const router = Router();
router.post('/register', register);
router.post('/login', login);
router.post('/google', googleLogin);

router.get('/metrics', (req, res) => {
  const token = String(process.env.AUTH_METRICS_TOKEN || '').trim();
  if (!token) return res.status(404).json({ message: 'Not found' });
  const supplied = String(req.headers['x-metrics-token'] || '').trim();
  if (!supplied || supplied !== token) return res.status(403).json({ message: 'Forbidden' });
  return res.status(200).json(getAuthMetricsSnapshot());
});

router.post('/metrics/reset', (req, res) => {
  const token = String(process.env.AUTH_METRICS_TOKEN || '').trim();
  if (!token) return res.status(404).json({ message: 'Not found' });
  const supplied = String(req.headers['x-metrics-token'] || '').trim();
  if (!supplied || supplied !== token) return res.status(403).json({ message: 'Forbidden' });
  resetAuthMetrics();
  return res.status(204).end();
});

export default router;
