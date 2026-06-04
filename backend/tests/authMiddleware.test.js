import express from 'express';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import { describe, expect, it, beforeEach, afterEach, jest } from '@jest/globals';
import { protect } from '../middleware/authMiddleware.js';

const buildApp = ({ requestId } = {}) => {
  const app = express();
  if (requestId) {
    app.use((req, _res, next) => {
      req.requestId = requestId;
      next();
    });
  }
  app.get('/protected', protect, (req, res) => {
    res.status(200).json({ ok: true, userId: req.userId });
  });
  return app;
};

describe('protect middleware', () => {
  const originalEnv = { ...process.env };
  const originalFetch = global.fetch;

  beforeEach(() => {
    jest.spyOn(console, 'warn').mockImplementation(() => {});
    process.env = { ...originalEnv };
    process.env.JWT_SECRET = 'test_secret';
    delete process.env.SUPABASE_URL;
    delete process.env.SUPABASE_ANON_KEY;
    delete process.env.VITE_SUPABASE_URL;
    delete process.env.VITE_SUPABASE_ANON_KEY;
    global.fetch = originalFetch;
  });

  afterEach(() => {
    process.env = { ...originalEnv };
    global.fetch = originalFetch;
    jest.restoreAllMocks();
  });

  it('returns NO_TOKEN when Authorization header missing', async () => {
    const app = buildApp();
    const res = await request(app).get('/protected');
    expect(res.statusCode).toBe(401);
    expect(res.body.code).toBe('NO_TOKEN');
  });

  it('includes requestId in error payload when available', async () => {
    const app = buildApp({ requestId: 'rid_1' });
    const res = await request(app).get('/protected');
    expect(res.statusCode).toBe(401);
    expect(res.body.code).toBe('NO_TOKEN');
    expect(res.body.requestId).toBe('rid_1');
  });

  it('returns TOKEN_EXPIRED for expired legacy JWT', async () => {
    const app = buildApp();
    const token = jwt.sign({ id: 'u1' }, process.env.JWT_SECRET, { expiresIn: '-1s' });
    const res = await request(app).get('/protected').set('Authorization', `Bearer ${token}`);
    expect(res.statusCode).toBe(401);
    expect(res.body.code).toBe('TOKEN_EXPIRED');
  });

  it('returns SUPABASE_NOT_CONFIGURED when legacy verify fails and Supabase not configured', async () => {
    const app = buildApp();
    const token = jwt.sign({ sub: 'sb-user' }, 'wrong_secret', { expiresIn: '1h' });
    const res = await request(app).get('/protected').set('Authorization', `Bearer ${token}`);
    expect(res.statusCode).toBe(401);
    expect(res.body.code).toBe('SUPABASE_NOT_CONFIGURED');
  });
});
