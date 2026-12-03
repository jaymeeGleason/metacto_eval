import type pg from 'pg';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../app.js';
import { loadConfig } from '../config.js';
import { API_ROUTES, FEEDBACK_TITLE_MAX, HTTP_STATUS } from '../constants.js';
import { createFreshTestPool } from '../test/db.js';
import { insertFeedbackRow, insertIssue, insertUser, truncateAll } from '../test/fixtures.js';
import { request, startServer } from '../test/http.js';
import type { TestServer } from '../test/http.js';

describe('feedback API', () => {
  let pool: pg.Pool;
  let server: TestServer;
  let aliceId: number;

  beforeAll(async () => {
    pool = await createFreshTestPool();
    server = await startServer(createApp(loadConfig({}), { db: pool }));
  });

  afterAll(async () => {
    await server.close();
    await pool.end();
  });

  beforeEach(async () => {
    await truncateAll(pool);
    aliceId = await insertUser(pool, 'Alice Nguyen');
  });

  const submit = (body: unknown, userId?: number) =>
    request(server.baseUrl, API_ROUTES.FEEDBACK, { method: 'POST', body, userId });

  const countRows = async (table: 'feedback' | 'issues'): Promise<number> => {
    const { rows } = await pool.query<{ n: number }>(`SELECT count(*)::int AS n FROM ${table}`);
    return rows[0]!.n;
  };

  describe('POST /api/feedback', () => {
    it('is anonymous by default: no user, name "Anonymous", and a new issue with demand 1', async () => {
      const { status, body } = await submit({ title: 'Slow dashboard', description: 'Takes 30s to load' });

      expect(status).toBe(HTTP_STATUS.CREATED);
      expect(body.feedback).toMatchObject({ userId: null, submitterName: 'Anonymous', title: 'Slow dashboard' });
      expect(body.issue).toMatchObject({
        id: body.feedback.issueId,
        status: 'NEW',
        priority: null,
        feedbackCount: 1,
        supportCount: 0,
        demandScore: 1,
      });
    });

    it('returns numeric ids, not strings', async () => {
      const { body } = await submit({ title: 'T', description: 'D' });

      expect(typeof body.feedback.id).toBe('number');
      expect(typeof body.feedback.issueId).toBe('number');
    });

    it('fills updated_at on create, equal to created_at', async () => {
      const { body } = await submit({ title: 'T', description: 'D' });

      expect(body.issue.updatedAt).toBeTruthy();
      expect(body.issue.updatedAt).toBe(body.issue.createdAt);
      expect(body.feedback.updatedAt).toBe(body.feedback.createdAt);
    });

    it('links a typed name to the logged-in user', async () => {
      const { body } = await submit({ title: 'T', description: 'D', submitterName: 'Alice N.' }, aliceId);

      expect(body.feedback).toMatchObject({ userId: aliceId, submitterName: 'Alice N.' });
    });

    it('stays anonymous when the name is left out, even if the user is logged in', async () => {
      const { body } = await submit({ title: 'T', description: 'D' }, aliceId);

      expect(body.feedback).toMatchObject({ userId: null, submitterName: 'Anonymous' });
    });

    it('treats a typed "anonymous" in any case as anonymous', async () => {
      const { body } = await submit({ title: 'T', description: 'D', submitterName: ' aNoNyMoUs ' }, aliceId);

      expect(body.feedback).toMatchObject({ userId: null, submitterName: 'Anonymous' });
    });

    it('keeps a typed name with no user when nobody is logged in', async () => {
      const { body } = await submit({ title: 'T', description: 'D', submitterName: 'Walk-in Wendy' });

      expect(body.feedback).toMatchObject({ userId: null, submitterName: 'Walk-in Wendy' });
    });

    it('trims whitespace from text fields', async () => {
      const { body } = await submit({ title: '  Spaced  ', description: '  out  ' });

      expect(body.feedback).toMatchObject({ title: 'Spaced', description: 'out' });
    });

    it('rejects a bad X-User-Id with 401 and saves nothing', async () => {
      const { status } = await submit({ title: 'T', description: 'D' }, 999999);

      expect(status).toBe(HTTP_STATUS.UNAUTHORIZED);
      expect(await countRows('feedback')).toBe(0);
    });

    it.each([
      ['a missing title', { description: 'D' }],
      ['an empty title', { title: '   ', description: 'D' }],
      ['a title that is too long', { title: 'x'.repeat(FEEDBACK_TITLE_MAX + 1), description: 'D' }],
      ['a missing description', { title: 'T' }],
      ['a non-string title', { title: 42, description: 'D' }],
    ])('rejects %s with 400 and saves nothing', async (_label, payload) => {
      const { status, body } = await submit(payload);

      expect(status).toBe(HTTP_STATUS.BAD_REQUEST);
      expect(body.error.code).toBe('VALIDATION_ERROR');
      expect(await countRows('feedback')).toBe(0);
      expect(await countRows('issues')).toBe(0);
    });
  });

  describe('GET /api/feedback/:issueId', () => {
    it('lists the issue feedback newest first and hides archived rows', async () => {
      const issueId = await insertIssue(pool);
      await insertFeedbackRow(pool, { issueId, title: 'old', createdAt: '2026-01-01T00:00:00Z' });
      await insertFeedbackRow(pool, { issueId, title: 'new', createdAt: '2026-02-01T00:00:00Z' });
      await insertFeedbackRow(pool, { issueId, title: 'gone', archived: true });
      await insertFeedbackRow(pool, { issueId: await insertIssue(pool), title: 'other issue' });

      const { status, body } = await request(server.baseUrl, `${API_ROUTES.FEEDBACK}/${issueId}`);

      expect(status).toBe(HTTP_STATUS.OK);
      expect(body.feedback.map((f: { title: string }) => f.title)).toEqual(['new', 'old']);
    });

    it('returns 404 for an issue that does not exist', async () => {
      const { status, body } = await request(server.baseUrl, `${API_ROUTES.FEEDBACK}/424242`);

      expect(status).toBe(HTTP_STATUS.NOT_FOUND);
      expect(body.error.code).toBe('NOT_FOUND');
    });

    it('returns 400 for a non-numeric id', async () => {
      const { status } = await request(server.baseUrl, `${API_ROUTES.FEEDBACK}/abc`);

      expect(status).toBe(HTTP_STATUS.BAD_REQUEST);
    });
  });

  describe('GET /api/users', () => {
    it('lists users for the fake-login dropdown', async () => {
      const { status, body } = await request(server.baseUrl, API_ROUTES.USERS);

      expect(status).toBe(HTTP_STATUS.OK);
      expect(body.users).toEqual([{ id: aliceId, name: 'Alice Nguyen', role: 'user' }]);
    });
  });
});
