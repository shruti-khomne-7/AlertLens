import { randomBytes } from 'node:crypto';
import express from 'express';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../src/services/auth.service.js', () => ({
  authenticate: vi.fn(),
  createUser: vi.fn(),
  findSessionUser: vi.fn(),
  listUsers: vi.fn(),
  revokeSession: vi.fn(),
}));

import { authenticate, findSessionUser, revokeSession } from '../src/services/auth.service.js';

let app;
let resetLoginAttempts;
const password = randomBytes(24).toString('hex');
const token = randomBytes(32).toString('hex');
const user = { id: 'test-user', email: 'test@example.com', role: 'admin' };
const loginBody = { email: user.email, password };

beforeAll(async () => {
  vi.stubEnv('NODE_ENV', 'production');
  vi.stubEnv('RENDER', 'true');
  ({ default: app } = await import('../src/app.js'));
  ({ resetLoginAttempts } = await import('../src/middleware/login-rate-limit.js'));
});

beforeEach(() => {
  vi.clearAllMocks();
  resetLoginAttempts();
  authenticate.mockResolvedValue({ token, user });
  findSessionUser.mockImplementation(async (value) => value === token ? user : null);
});

afterAll(() => vi.unstubAllEnvs());

describe('Render deployment security', () => {
  it('trusts only the immediate proxy and recognizes forwarded HTTPS', async () => {
    expect(app.get('trust proxy')).toBe(1);
    const probe = express();
    probe.set('trust proxy', app.get('trust proxy'));
    probe.get('/', (req, res) => res.json({ secure: req.secure, ip: req.ip }));
    const response = await request(probe).get('/')
      .set('X-Forwarded-Proto', 'https')
      .set('X-Forwarded-For', '198.51.100.9, 203.0.113.10');
    expect(response.body).toEqual({ secure: true, ip: '203.0.113.10' });
  });

  it('issues and clears a secure production cookie and protects the session endpoint', async () => {
    const login = await request(app).post('/api/auth/login').send(loginBody);
    expect(login.status).toBe(200);
    const cookie = login.headers['set-cookie'][0];
    expect(cookie).toContain('HttpOnly');
    expect(cookie).toContain('Secure');
    expect(cookie).toContain('SameSite=Strict');
    expect(cookie).toContain('Path=/');
    expect(cookie).toContain('Max-Age=43200');
    expect(cookie).not.toContain('Domain=');
    const session = cookie.split(';')[0];
    expect((await request(app).get('/api/auth/me')).status).toBe(401);
    expect((await request(app).get('/api/auth/me').set('Cookie', session)).status).toBe(200);
    const logout = await request(app).post('/api/auth/logout').set('Cookie', session);
    expect(logout.status).toBe(204);
    expect(logout.headers['set-cookie'][0]).toContain('Secure');
    expect(logout.headers['set-cookie'][0]).toContain('Max-Age=0');
    expect(revokeSession).toHaveBeenCalledWith(token);
  });

  it('limits failed logins by the address nearest the trusted proxy', async () => {
    authenticate.mockResolvedValue(null);
    for (let i = 0; i < 10; i++) {
      const response = await request(app).post('/api/auth/login')
        .set('X-Forwarded-For', '203.0.113.10').send(loginBody);
      expect(response.status).toBe(401);
    }
    expect((await request(app).post('/api/auth/login')
      .set('X-Forwarded-For', '203.0.113.10').send(loginBody)).status).toBe(429);
    expect((await request(app).post('/api/auth/login')
      .set('X-Forwarded-For', '203.0.113.11').send(loginBody)).status).toBe(401);
  });
});
