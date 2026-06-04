import express from 'express';
import dotenv from 'dotenv';
import cors from 'cors';
import crypto from 'crypto';
import connectDB from './config/db.js';
import authRoutes from './routes/authRoutes.js';
import userRoutes from './routes/userRoutes.js';
import portfolioRoutes from './routes/portfolioRoutes.js';
import projectRoutes from './routes/projectRoutes.js';
import sectionRoutes from './routes/sectionRoutes.js';
import builderDocRoutes from './routes/builderDocRoutes.js';
import analyzerRoutes from './analyzer/analyzerRoutes.js';
import { errorHandler } from './middleware/errorHandler.js';
import { fileURLToPath } from 'url';
import path from 'path';

dotenv.config();
const app = express();

app.use(cors());
app.use(express.json({ limit: process.env.JSON_BODY_LIMIT || '25mb' }));
app.use('/uploads', express.static(path.join(process.cwd(), 'uploads')));
app.use((req, res, next) => {
  const incoming = req.headers['x-request-id'];
  const requestId = typeof incoming === 'string' && incoming.trim() ? incoming.trim() : crypto.randomUUID();
  req.requestId = requestId;
  res.setHeader('x-request-id', requestId);
  next();
});

app.use('/api/auth', authRoutes);
app.use('/api/users', userRoutes);
app.use('/api/portfolios', portfolioRoutes);
app.use('/api/portfolio', portfolioRoutes);
app.use('/api/projects', projectRoutes);
app.use('/api/sections', sectionRoutes);
app.use('/api/analyzer', analyzerRoutes);
app.use('/api/builder-docs', builderDocRoutes);

app.use(errorHandler);

const PORT = process.env.PORT || 5000;

const isMain = (() => {
  try {
    const self = fileURLToPath(import.meta.url);
    const argv = process.argv?.[1];
    if (!argv) return false;
    return path.resolve(argv) === path.resolve(self);
  } catch {
    return false;
  }
})();

if (isMain) {
  connectDB()
    .then(() => {
      app.listen(PORT, () => console.log(`Server running on port ${PORT}`));
    })
    .catch((err) => {
      console.error(err?.message || err);
      process.exit(1);
    });
}

export default app;
