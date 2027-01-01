import mongoose from 'mongoose';
import request from 'supertest';
import { afterEach, describe, expect, it } from 'vitest';
import app from '../src/app.js';

const originalReadyState = mongoose.connection.readyState;

afterEach(() => {
  mongoose.connection.readyState = originalReadyState;
});

describe('GET /api/health', () => {
  it('reports an unavailable database as unhealthy', async () => {
    mongoose.connection.readyState = 0;

    const response = await request(app).get('/api/health');

    expect(response.status).toBe(503);
    expect(response.body).toEqual({
      status: 'error',
      database: { connected: false, state: 'disconnected' },
    });
  });

  describe('request error handling', () => {
    it('returns 413 for JSON bodies exceeding the configured request limit', async () => {
      const response = await request(app)
        .post('/api/alerts')
        .send({ payload: 'x'.repeat(300 * 1024) });

      expect(response.status).toBe(413);
      expect(response.body.error.message).not.toBe('Internal server error');
    });
  });

  it('reports a connected database as healthy', async () => {
    mongoose.connection.readyState = 1;

    const response = await request(app).get('/api/health');

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      status: 'ok',
      database: { connected: true, state: 'connected' },
    });
  });

  it('routes missing paths through centralized error handling', async () => {
    const response = await request(app).get('/missing');

    expect(response.status).toBe(404);
    expect(response.body).toEqual({
      error: { message: 'Route not found: GET /missing' },
    });
  });
});
