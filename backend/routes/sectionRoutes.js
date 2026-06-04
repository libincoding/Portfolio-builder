import { Router } from 'express';
import { getSections, saveSection } from '../controllers/sectionController.js';
import { protect } from '../middleware/authMiddleware.js';

const router = Router();
router.use(protect);
router.get('/', getSections);
router.post('/', saveSection);

export default router;
