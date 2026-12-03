import express from 'express';
import type pg from 'pg';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { HTTP_STATUS } from '../constants.js';
import { createFreshTestPool } from '../test/db.js';
import { insertUser, truncateAll } from '../test/fixtures.js';
import { request, startServer } from '../test/http.js';
import type { TestServer } from '../test/http.js';
import { errorHandler } from './errorHandler.js';
import { identify, requireAdmin, requireUser } from './identity.js';

describe('identity middleware', () => {
  let pool: pg.Pool;
  let server: TestServer;
  let pmId: number;
  let userId: number;

  beforeAll(async () => {
    pool = await createFreshTestPool();
    // A tiny app with one open route and one PM-only route, since no real PM-only endpoint exists yet.
    const app = express();
    app.use(identify(pool));
    app.get('/whoami', (req, res) => {
      res.json({ user: req.user ?? null });
    });
    app.post('/user-only', requireUser, (_req, res) => {
      res.json({ ok: true });
    });
    app.post('/pm-only', requireAdmin, (_req, res) => {
      res.json({ ok: true });
    });
    app.use(errorHandler);
    server = await startServer(app);
  });

  afterAll(async () => {
    await server.close();
    await pool.end();
  });

  beforeEach(async () => {
    await truncateAll(pool);
    pmId = await insertUser(pool, 'Pat PM', 'admin');
    userId = await insertUser(pool, 'Uma User', 'user');
  });

  it('treats a request with no header as an anonymous visitor', async () => {
    const { status, body } = await request(server.baseUrl, '/whoami');

    expect(status).toBe(HTTP_STATUS.OK);
    expect(body.user).toBeNull();
  });

  it('attaches the user named by the header', async () => {
    const { body } = await request(server.baseUrl, '/whoami', { userId });

    expect(body.user).toEqual({ id: userId, name: 'Uma User', role: 'user' });
  });

  it.each(['garbage', '0', '-3', '1.5', '999999'])('rejects X-User-Id "%s" with 401', async (bad) => {
    const { status, body } = await request(server.baseUrl, '/whoami', { userId: bad });

    expect(status).toBe(HTTP_STATUS.UNAUTHORIZED);
    expect(body.error.code).toBe('UNAUTHORIZED');
  });

  it('requireUser: 401 with no user, 200 for any logged-in user including a regular one', async () => {
    const anonymous = await request(server.baseUrl, '/user-only', { method: 'POST' });
    const regular = await request(server.baseUrl, '/user-only', { method: 'POST', userId });

    expect(anonymous.status).toBe(HTTP_STATUS.UNAUTHORIZED);
    expect(regular.status).toBe(HTTP_STATUS.OK);
  });

  it('requireAdmin: 401 with no user, 403 for a regular user, 200 for a PM', async () => {
    const anonymous = await request(server.baseUrl, '/pm-only', { method: 'POST' });
    const regular = await request(server.baseUrl, '/pm-only', { method: 'POST', userId });
    const pm = await request(server.baseUrl, '/pm-only', { method: 'POST', userId: pmId });

    expect(anonymous.status).toBe(HTTP_STATUS.UNAUTHORIZED);
    expect(regular.status).toBe(HTTP_STATUS.FORBIDDEN);
    expect(regular.body.error.code).toBe('FORBIDDEN');
    expect(pm.status).toBe(HTTP_STATUS.OK);
  });
});
