import { Router } from 'express';
import { createOne, deleteOne, getAll, getUserPortfolios, savePortfolio, updateOne } from '../controllers/portfolioController.js';
import { protect } from '../middleware/authMiddleware.js';

const router = Router();
router.post('/save', protect, savePortfolio);
router.get('/user/:userId', protect, getUserPortfolios);
router.get('/', protect, getAll);
router.post('/', protect, createOne);
router.put('/:id', protect, updateOne);
router.delete('/:id', protect, deleteOne);
export default router;
