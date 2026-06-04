import request from 'supertest';
import mongoose from 'mongoose';
import { jest } from '@jest/globals';
import app from '../server.js';
import Portfolio from '../models/Portfolio.js';
import connectDB from '../config/db.js';

jest.setTimeout(30000);

const runIntegration = String(process.env.RUN_INTEGRATION_TESTS || '').toLowerCase() === 'true';

const suite = runIntegration ? describe : describe.skip;

suite('API', () => {
  const createdPortfolioIds = [];

  beforeAll(async () => {
    await connectDB();
  });

  afterAll(async () => {
    if (createdPortfolioIds.length) {
      await Portfolio.deleteMany({ _id: { $in: createdPortfolioIds } });
    }
    await mongoose.connection.close();
  });

  it('registers a new user', async () => {
    const res = await request(app)
      .post('/api/auth/register')
      .send({
        name: 'Test User',
        email: `test${Date.now()}@example.com`,
        password: 'password123'
      });
    expect(res.statusCode).toEqual(201);
    expect(res.body).toHaveProperty('token');
  });

  it('logs in an existing user', async () => {
    const email = `login${Date.now()}@example.com`;
    await request(app).post('/api/auth/register').send({
      name: 'Login User',
      email,
      password: 'password123'
    });

    const res = await request(app)
      .post('/api/auth/login')
      .send({
        email,
        password: 'password123'
      });
    expect(res.statusCode).toEqual(200);
    expect(res.body).toHaveProperty('token');
  });

  it('creates and lists portfolios for the authenticated user', async () => {
    const email = `portfolio${Date.now()}@example.com`;
    const registerRes = await request(app).post('/api/auth/register').send({
      name: 'Portfolio User',
      email,
      password: 'password123',
    });

    const token = registerRes.body.token;
    expect(token).toBeTruthy();

    const createRes = await request(app)
      .post('/api/portfolios')
      .set('Authorization', `Bearer ${token}`)
      .send({ title: 'My Portfolio', content: { pages: [] } });

    expect(createRes.statusCode).toEqual(201);
    expect(createRes.body).toHaveProperty('_id');
    expect(createRes.body).toHaveProperty('title', 'My Portfolio');
    createdPortfolioIds.push(createRes.body._id);

    const listRes = await request(app)
      .get('/api/portfolios')
      .set('Authorization', `Bearer ${token}`);

    expect(listRes.statusCode).toEqual(200);
    expect(Array.isArray(listRes.body)).toBe(true);
    expect(listRes.body.length).toBeGreaterThanOrEqual(1);
  });
});
