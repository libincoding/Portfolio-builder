import request from 'supertest';
import mongoose from 'mongoose';
import { jest } from '@jest/globals';
import app from '../server.js';
import connectDB from '../config/db.js';
import BuilderDocument from '../models/BuilderDocument.js';
import BuilderSaveAttempt from '../models/BuilderSaveAttempt.js';

jest.setTimeout(30000);

const runIntegration = String(process.env.RUN_INTEGRATION_TESTS || '').toLowerCase() === 'true';
const suite = runIntegration ? describe : describe.skip;

suite('Builder docs', () => {
  const created = [];

  beforeAll(async () => {
    await connectDB();
  });

  afterAll(async () => {
    if (created.length) {
      await BuilderDocument.deleteMany({ _id: { $in: created } });
    }
    await BuilderSaveAttempt.deleteMany({});
    await mongoose.connection.close();
  });

  it('saves and fetches builder document with audit', async () => {
    const email = `builder${Date.now()}@example.com`;
    const registerRes = await request(app).post('/api/auth/register').send({
      name: 'Builder User',
      email,
      password: 'password123',
    });

    const token = registerRes.body.token;
    expect(token).toBeTruthy();

    const portfolioId = `portfolio_${Date.now()}`;
    const doc = { id: portfolioId, pages: [{ id: 'page_1', blocks: [], elements: [] }], activePageId: 'page_1', updatedAt: new Date().toISOString() };

    const saveRes = await request(app)
      .put(`/api/builder-docs/${portfolioId}`)
      .set('Authorization', `Bearer ${token}`)
      .send({ doc, attempt: 1 });

    expect(saveRes.statusCode).toBe(200);
    expect(saveRes.body).toHaveProperty('ok', true);
    expect(saveRes.body).toHaveProperty('portfolioId', portfolioId);
    expect(saveRes.body).toHaveProperty('serverRevision');

    const record = await BuilderDocument.findOne({ portfolioId });
    expect(record).toBeTruthy();
    created.push(record._id);

    const getRes = await request(app)
      .get(`/api/builder-docs/${portfolioId}`)
      .set('Authorization', `Bearer ${token}`);

    expect(getRes.statusCode).toBe(200);
    expect(getRes.body).toHaveProperty('portfolioId', portfolioId);
    expect(getRes.body).toHaveProperty('doc');
    expect(Array.isArray(getRes.body.doc.pages)).toBe(true);

    const auditRes = await request(app)
      .get(`/api/builder-docs/${portfolioId}/audit`)
      .set('Authorization', `Bearer ${token}`);

    expect(auditRes.statusCode).toBe(200);
    expect(auditRes.body).toHaveProperty('portfolioId', portfolioId);
    expect(Array.isArray(auditRes.body.items)).toBe(true);
    expect(auditRes.body.items.length).toBeGreaterThanOrEqual(1);
    expect(auditRes.body.items[0]).toHaveProperty('status');
  });

  it('logs failed save attempts', async () => {
    const email = `builderfail${Date.now()}@example.com`;
    const registerRes = await request(app).post('/api/auth/register').send({
      name: 'Builder Fail User',
      email,
      password: 'password123',
    });

    const token = registerRes.body.token;
    expect(token).toBeTruthy();

    const portfolioId = `portfolio_fail_${Date.now()}`;

    const badRes = await request(app)
      .put(`/api/builder-docs/${portfolioId}`)
      .set('Authorization', `Bearer ${token}`)
      .send({ doc: { updatedAt: new Date().toISOString() } });

    expect(badRes.statusCode).toBe(400);

    const auditRes = await request(app)
      .get(`/api/builder-docs/${portfolioId}/audit`)
      .set('Authorization', `Bearer ${token}`);

    expect(auditRes.statusCode).toBe(200);
    const items = auditRes.body.items || [];
    expect(items.some((x) => x.status === 'failure')).toBe(true);
  });
});
