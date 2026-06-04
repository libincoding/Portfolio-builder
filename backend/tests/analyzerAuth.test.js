import express from 'express';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import { describe, expect, it, beforeEach, afterEach, jest } from '@jest/globals';
import { analyzerProtect } from '../analyzer/analyzerAuth.js';

const buildApp = () => {
  const app = express();
  app.get('/protected', analyzerProtect, (req, res) => {
    res.status(200).json({ ok: true, userId: req.userId });
  });
  return app;
};

describe('analyzerProtect', () => {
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
    global.fetch = undefined;
  });

  afterEach(() => {
    process.env = { ...originalEnv };
    global.fetch = originalFetch;
    jest.restoreAllMocks();
  });

  it('rejects missing token', async () => {
    const app = buildApp();
    const res = await request(app).get('/protected');
    expect(res.statusCode).toBe(401);
    expect(res.body.code).toBe('NO_TOKEN');
  });

  it('rejects malformed token', async () => {
    const app = buildApp();
    const res = await request(app).get('/protected').set('Authorization', 'Bearer not-a-jwt');
    expect(res.statusCode).toBe(401);
    expect(res.body.code).toBe('INVALID_TOKEN');
  });

  it('rejects expired legacy token', async () => {
    const app = buildApp();
    const token = jwt.sign({ id: 'u1' }, process.env.JWT_SECRET, { expiresIn: '-1s' });
    const res = await request(app).get('/protected').set('Authorization', `Bearer ${token}`);
    expect(res.statusCode).toBe(401);
    expect(res.body.code).toBe('TOKEN_EXPIRED');
  });

  it('accepts valid legacy token', async () => {
    const app = buildApp();
    const token = jwt.sign({ id: 'u2' }, process.env.JWT_SECRET, { expiresIn: '1h' });
    const res = await request(app).get('/protected').set('Authorization', `Bearer ${token}`);
    expect(res.statusCode).toBe(200);
    expect(res.body).toMatchObject({ ok: true, userId: 'u2' });
  });

  it('accepts valid Supabase token via user endpoint', async () => {
    const app = buildApp();
    process.env.SUPABASE_URL = 'https://example.supabase.co';
    process.env.SUPABASE_ANON_KEY = 'anon';
    global.fetch = jest.fn(async () => ({
      ok: true,
      status: 200,
      json: async () => ({ id: 'sb1' }),
    }));

    const res = await request(app).get('/protected').set('Authorization', 'Bearer sb-access-token');
    expect(res.statusCode).toBe(200);
    expect(res.body).toMatchObject({ ok: true, userId: 'sb1' });
    expect(global.fetch).toHaveBeenCalledTimes(1);
  });

  it('rejects expired Supabase token', async () => {
    const app = buildApp();
    process.env.SUPABASE_URL = 'https://example.supabase.co';
    process.env.SUPABASE_ANON_KEY = 'anon';
    global.fetch = jest.fn(async () => ({
      ok: false,
      status: 401,
      json: async () => ({ error_description: 'JWT expired' }),
    }));

    const res = await request(app).get('/protected').set('Authorization', 'Bearer sb-access-token');
    expect(res.statusCode).toBe(401);
    expect(res.body.code).toBe('TOKEN_EXPIRED');
  });
});
