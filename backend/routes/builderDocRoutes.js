import { Router } from 'express';
import { protect } from '../middleware/authMiddleware.js';
import { getBuilderDoc, getBuilderDocAudit, saveBuilderDoc } from '../controllers/builderDocController.js';

const router = Router();
router.use(protect);

router.get('/:portfolioId/audit', getBuilderDocAudit);
router.get('/:portfolioId', getBuilderDoc);
router.put('/:portfolioId', saveBuilderDoc);

export default router;
