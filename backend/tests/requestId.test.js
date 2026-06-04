import request from 'supertest';
import { describe, expect, it, beforeEach, afterEach, jest } from '@jest/globals';
import app from '../server.js';

describe('request id middleware', () => {
  beforeEach(() => {
    jest.spyOn(console, 'warn').mockImplementation(() => {});
    jest.spyOn(console, 'error').mockImplementation(() => {});
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('sets x-request-id header', async () => {
    const res = await request(app).get('/api/analyzer/history');
    expect(res.headers['x-request-id']).toBeTruthy();
  });

  it('hides auth metrics endpoint when not configured', async () => {
    const res = await request(app).get('/api/auth/metrics');
    expect(res.statusCode).toBe(404);
  });
});
