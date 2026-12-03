import type pg from 'pg';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../app.js';
import { loadConfig } from '../config.js';
import { API_ROUTES, HTTP_STATUS } from '../constants.js';
import { createFreshTestPool } from '../test/db.js';
import { insertIssue, truncateAll } from '../test/fixtures.js';
import type { IssueFixture } from '../test/fixtures.js';
import { request, startServer } from '../test/http.js';
import type { TestServer } from '../test/http.js';

describe('issues API', () => {
  let pool: pg.Pool;
  let server: TestServer;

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
  });

  const list = (query = '') => request(server.baseUrl, `${API_ROUTES.ISSUES}${query}`);
  const titles = (body: { issues: { title: string }[] }): string[] => body.issues.map((i) => i.title);
  const seed = async (...fixtures: IssueFixture[]): Promise<void> => {
    for (const fixture of fixtures) await insertIssue(pool, fixture);
  };

  it('returns an empty list for an empty database', async () => {
    const { status, body } = await list();

    expect(status).toBe(HTTP_STATUS.OK);
    expect(body).toMatchObject({ issues: [], total: 0 });
  });

  it('returns camelCase fields with numbers and a plain date, not strings or Date objects', async () => {
    await seed({ title: 'A', demandScore: 2.5 });
    await pool.query(`UPDATE issues SET target_date = '2026-03-15'`);

    const { body } = await list();

    expect(body.issues[0]).toMatchObject({ demandScore: 2.5, feedbackCount: 0, targetDate: '2026-03-15' });
    expect(typeof body.issues[0].demandScore).toBe('number');
  });

  describe('sorting', () => {
    it('puts the highest demand first', async () => {
      await seed({ title: 'low', demandScore: 1 }, { title: 'high', demandScore: 9 }, { title: 'mid', demandScore: 4.5 });

      expect(titles((await list()).body)).toEqual(['high', 'mid', 'low']);
    });

    it('breaks demand ties by priority: HIGH, MED, LOW, then unset', async () => {
      await seed(
        { title: 'unset', demandScore: 3 },
        { title: 'low', demandScore: 3, priority: 'LOW' },
        { title: 'high', demandScore: 3, priority: 'HIGH' },
        { title: 'med', demandScore: 3, priority: 'MED' },
      );

      expect(titles((await list()).body)).toEqual(['high', 'med', 'low', 'unset']);
    });

    it('breaks remaining ties by most recently updated, then by id', async () => {
      await seed(
        { title: 'older', updatedAt: '2026-01-01T00:00:00Z' },
        { title: 'newer', updatedAt: '2026-02-01T00:00:00Z' },
        { title: 'same-time-first', updatedAt: '2026-01-01T00:00:00Z' },
      );

      // "older" was inserted before "same-time-first", so it wins the final id tie-break.
      expect(titles((await list()).body)).toEqual(['newer', 'older', 'same-time-first']);
    });
  });

  describe('archived toggle', () => {
    it('hides archived issues by default and shows them with include_archived=true', async () => {
      await seed({ title: 'live' }, { title: 'archived', archived: true });

      expect(titles((await list()).body)).toEqual(['live']);
      expect(titles((await list('?include_archived=true')).body).sort()).toEqual(['archived', 'live']);
    });
  });

  describe('status filter', () => {
    beforeEach(async () => {
      await seed(
        { title: 'new', status: 'NEW' },
        { title: 'backlog', status: 'IN_BACKLOG' },
        { title: 'shipped', status: 'SHIPPED' },
      );
    });

    it('filters by one status', async () => {
      expect(titles((await list('?status=IN_BACKLOG')).body)).toEqual(['backlog']);
    });

    it('accepts several statuses as a comma list or as repeated params', async () => {
      const comma = titles((await list('?status=NEW,SHIPPED')).body).sort();
      const repeated = titles((await list('?status=NEW&status=SHIPPED')).body).sort();

      expect(comma).toEqual(['new', 'shipped']);
      expect(repeated).toEqual(comma);
    });
  });

  describe('priority filter', () => {
    beforeEach(async () => {
      await seed(
        { title: 'high', priority: 'HIGH' },
        { title: 'low', priority: 'LOW' },
        { title: 'unset', priority: null },
      );
    });

    it('filters by a priority', async () => {
      expect(titles((await list('?priority=HIGH')).body)).toEqual(['high']);
    });

    it('matches issues with no priority via UNSET', async () => {
      expect(titles((await list('?priority=UNSET')).body)).toEqual(['unset']);
    });

    it('combines named priorities with UNSET', async () => {
      expect(titles((await list('?priority=LOW,UNSET')).body).sort()).toEqual(['low', 'unset']);
    });
  });

  describe('updated date filter (inclusive calendar days, UTC)', () => {
    beforeEach(async () => {
      await seed(
        { title: 'day-before-end', updatedAt: '2026-03-09T23:59:59.999Z' },
        { title: 'day-start', updatedAt: '2026-03-10T00:00:00Z' },
        { title: 'day-end', updatedAt: '2026-03-10T23:59:59.999Z' },
        { title: 'day-after-start', updatedAt: '2026-03-11T00:00:00Z' },
      );
    });

    it('includes the whole day when from and to are the same date', async () => {
      const { body } = await list('?updated_from=2026-03-10&updated_to=2026-03-10');

      expect(titles(body).sort()).toEqual(['day-end', 'day-start']);
    });

    it('supports an open-ended "from"', async () => {
      expect(titles((await list('?updated_from=2026-03-11')).body)).toEqual(['day-after-start']);
    });

    it('supports an open-ended "to", including the whole last day', async () => {
      const { body } = await list('?updated_to=2026-03-10');

      expect(titles(body).sort()).toEqual(['day-before-end', 'day-end', 'day-start']);
    });
  });

  describe('combined filters, total and statusCounts', () => {
    beforeEach(async () => {
      await seed(
        { title: 'a', status: 'NEW', priority: 'HIGH' },
        { title: 'b', status: 'NEW', priority: 'LOW' },
        { title: 'c', status: 'SHIPPED', priority: 'HIGH' },
        { title: 'd', status: 'SHIPPED', priority: 'HIGH', archived: true },
      );
    });

    it('ANDs different filters together', async () => {
      expect(titles((await list('?status=NEW&priority=HIGH')).body)).toEqual(['a']);
    });

    it('reports total ignoring filters (but not the archived toggle)', async () => {
      expect((await list('?status=NEW')).body.total).toBe(3);
      expect((await list('?status=NEW&include_archived=true')).body.total).toBe(4);
    });

    it('reports statusCounts for every status, including zeros', async () => {
      const { statusCounts } = (await list()).body;

      expect(statusCounts).toEqual({
        NEW: 2,
        UNDER_REVIEW: 0,
        IN_BACKLOG: 0,
        PLANNED: 0,
        IN_PROGRESS: 0,
        SHIPPED: 1,
        DECLINED: 0,
      });
    });

    it('computes statusCounts ignoring the status filter, but respecting the others', async () => {
      const { statusCounts } = (await list('?status=NEW&priority=HIGH')).body;

      expect(statusCounts).toMatchObject({ NEW: 1, SHIPPED: 1 });
    });
  });

  describe('invalid input', () => {
    it.each([
      ['an unknown status', '?status=BOGUS'],
      ['an unknown priority', '?priority=URGENT'],
      ['a malformed date', '?updated_from=yesterday'],
      ['an impossible date', '?updated_to=2026-02-31'],
      ['a reversed date range', '?updated_from=2026-03-10&updated_to=2026-03-01'],
      ['a bad archived flag', '?include_archived=maybe'],
    ])('returns 400 for %s', async (_label, query) => {
      const { status, body } = await list(query);

      expect(status).toBe(HTTP_STATUS.BAD_REQUEST);
      expect(body.error.code).toBe('VALIDATION_ERROR');
    });
  });
});
