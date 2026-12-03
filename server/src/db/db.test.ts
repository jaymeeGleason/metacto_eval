import type pg from 'pg';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { ISSUE_STATUSES, MS_PER_DAY, PRIORITIES, USER_ROLES } from '../constants.js';
import type { UserRole } from '../constants.js';
import { recomputeIssueCounts } from '../repositories/issueRepo.js';
import { createMockTicketProvider } from '../tickets/mockTicketProvider.js';
import { createFreshTestPool } from '../test/db.js';
import { insertIssue, insertUser, truncateAll } from '../test/fixtures.js';
import { runMigrations } from './migrate.js';
import { SEED_FEEDBACK } from './seed/feedback.js';
import { seedDatabase } from './seed/seed.js';
import { SEED_USERS } from './seed/users.js';

describe('database', () => {
  let pool: pg.Pool;

  beforeAll(async () => {
    pool = await createFreshTestPool();
  });

  afterAll(async () => {
    await pool.end();
  });

  beforeEach(async () => {
    await truncateAll(pool);
  });

  const partitionOf = async (createdAt: string): Promise<string> => {
    const { rows } = await pool.query<{ partition: string }>(
      `INSERT INTO feedback (title, description, created_at) VALUES ('t', 'd', $1)
       RETURNING tableoid::regclass::text AS partition`,
      [createdAt],
    );
    return rows[0]!.partition;
  };

  describe('migrations', () => {
    it('are idempotent: a second run applies nothing', async () => {
      expect(await runMigrations(pool)).toEqual([]);
    });
  });

  describe('feedback partitioning by created_at year', () => {
    it('stores each row in its year partition', async () => {
      expect(await partitionOf('2025-06-15T12:00:00Z')).toBe('feedback_2025');
      expect(await partitionOf('2026-03-01T00:00:00Z')).toBe('feedback_2026');
      expect(await partitionOf('2027-12-31T23:59:59Z')).toBe('feedback_2027');
    });

    it('sends years without a partition to the default partition instead of failing', async () => {
      expect(await partitionOf('2019-01-01T00:00:00Z')).toBe('feedback_default');
      expect(await partitionOf('2035-01-01T00:00:00Z')).toBe('feedback_default');
    });

    it('lets queries on recent dates skip old years (partition pruning)', async () => {
      const { rows } = await pool.query<{ 'QUERY PLAN': string }>(
        `EXPLAIN SELECT * FROM feedback WHERE created_at >= '2026-06-01' AND created_at < '2026-07-01'`,
      );
      const plan = rows.map((r) => r['QUERY PLAN']).join('\n');
      expect(plan).toContain('feedback_2026');
      expect(plan).not.toContain('feedback_2025');
      expect(plan).not.toContain('feedback_2024');
    });

    it('defaults to an anonymous submitter with no user and no issue', async () => {
      await pool.query(`INSERT INTO feedback (title, description) VALUES ('t', 'd')`);
      const { rows } = await pool.query(`SELECT user_id, submitter_name, issue_id, archived_at FROM feedback`);
      expect(rows[0]).toEqual({ user_id: null, submitter_name: 'Anonymous', issue_id: null, archived_at: null });
    });

    it('rejects feedback pointing at a user or issue that does not exist', async () => {
      await expect(
        pool.query(`INSERT INTO feedback (user_id, title, description) VALUES (9999, 't', 'd')`),
      ).rejects.toThrow();
      await expect(
        pool.query(`INSERT INTO feedback (issue_id, title, description) VALUES (9999, 't', 'd')`),
      ).rejects.toThrow();
    });
  });

  describe('timestamps', () => {
    it('fills created_at and updated_at on insert, so updated_at is never null', async () => {
      await insertIssue(pool);
      const { rows } = await pool.query<{ created_at: Date; updated_at: Date }>(
        'SELECT created_at, updated_at FROM issues',
      );
      expect(rows[0]!.created_at).toBeInstanceOf(Date);
      expect(rows[0]!.updated_at).toBeInstanceOf(Date);
    });
  });

  describe('constraints', () => {
    it('accept every value in the shared constants (constants and SQL cannot drift)', async () => {
      for (const role of USER_ROLES) await insertUser(pool, `u-${role}`, role);
      for (const status of ISSUE_STATUSES) {
        await pool.query(`INSERT INTO issues (title, description, status) VALUES ('t', 'd', $1)`, [status]);
      }
      for (const priority of PRIORITIES) {
        await pool.query(`INSERT INTO issues (title, description, priority) VALUES ('t', 'd', $1)`, [priority]);
      }
      const { rows } = await pool.query<{ n: string }>('SELECT count(*) AS n FROM issues');
      expect(Number(rows[0]!.n)).toBe(ISSUE_STATUSES.length + PRIORITIES.length);
    });

    it('reject values outside the allowed sets', async () => {
      await expect(insertUser(pool, 'bad', 'superuser' as UserRole)).rejects.toThrow();
      await expect(
        pool.query(`INSERT INTO issues (title, description, status) VALUES ('t', 'd', 'DONE')`),
      ).rejects.toThrow();
      await expect(
        pool.query(`INSERT INTO issues (title, description, priority) VALUES ('t', 'd', 'URGENT')`),
      ).rejects.toThrow();
    });

    it('default a new issue to status NEW with no priority', async () => {
      await insertIssue(pool);
      const { rows } = await pool.query('SELECT status, priority, feedback_count, demand_score FROM issues');
      expect(rows[0]).toEqual({ status: 'NEW', priority: null, feedback_count: 0, demand_score: '0.00' });
    });

    it('allow only one "Me too" per user per issue', async () => {
      const userId = await insertUser(pool);
      const issueId = await insertIssue(pool);
      await pool.query('INSERT INTO issue_support (issue_id, user_id) VALUES ($1, $2)', [issueId, userId]);

      await expect(
        pool.query('INSERT INTO issue_support (issue_id, user_id) VALUES ($1, $2)', [issueId, userId]),
      ).rejects.toThrow();
    });

    it('keep notes as soft-deletable rows', async () => {
      const userId = await insertUser(pool, 'PM', 'admin');
      const issueId = await insertIssue(pool);
      await pool.query('INSERT INTO notes (user_id, issue_id, note) VALUES ($1, $2, $3)', [userId, issueId, 'hi']);
      await pool.query('UPDATE notes SET deleted_at = now()');

      const { rows } = await pool.query('SELECT count(*)::int AS n FROM notes');
      expect(rows[0]!.n).toBe(1);
    });
  });

  describe('seedDatabase', () => {
    const NOW = new Date('2026-12-02T12:00:00Z');
    const THEMES = [...new Set(SEED_FEEDBACK.map((f) => f.group))];

    // The issue for a theme is titled after its first request in the seed file.
    const titleOf = (group: string): string => SEED_FEEDBACK.find((f) => f.group === group)!.title;

    interface SeededIssue {
      id: number;
      title: string;
      status: string;
      priority: string | null;
      feedback_count: number;
      support_count: number;
      demand_score: number;
      jira_key: string | null;
      jira_url: string | null;
      target_date: string | null;
      created_at: Date;
      updated_at: Date;
    }

    const seededIssue = async (group: string): Promise<SeededIssue> => {
      const { rows } = await pool.query<SeededIssue>(
        `SELECT id, title, status, priority, feedback_count, support_count, demand_score::float8 AS demand_score,
                jira_key, jira_url, to_char(target_date, 'YYYY-MM-DD') AS target_date, created_at, updated_at
         FROM issues WHERE title = $1`,
        [titleOf(group)],
      );
      expect(rows).toHaveLength(1);
      return rows[0]!;
    };

    it('loads every user and request, grouped into one issue per theme, plus some "Me too"', async () => {
      const summary = await seedDatabase(pool, NOW);

      expect(summary).toEqual({
        users: SEED_USERS.length,
        feedback: SEED_FEEDBACK.length,
        issues: THEMES.length,
        supports: 12,
      });
      const { rows } = await pool.query(
        `SELECT (SELECT count(*)::int FROM users) AS users,
                (SELECT count(*)::int FROM feedback) AS feedback,
                (SELECT count(*)::int FROM feedback WHERE issue_id IS NULL) AS unassigned,
                (SELECT count(*)::int FROM issues) AS issues,
                (SELECT count(*)::int FROM issue_support) AS supports`,
      );
      expect(rows[0]).toEqual({
        users: SEED_USERS.length,
        feedback: SEED_FEEDBACK.length,
        unassigned: 0,
        issues: THEMES.length,
        supports: 12,
      });
    });

    it('is repeatable: seeding twice gives the same counts, not doubled data', async () => {
      await seedDatabase(pool, NOW);
      await seedDatabase(pool, NOW);

      const { rows } = await pool.query(
        `SELECT (SELECT count(*)::int FROM feedback) AS feedback,
                (SELECT count(*)::int FROM issues) AS issues,
                (SELECT count(*)::int FROM issue_support) AS supports`,
      );
      expect(rows[0]).toEqual({ feedback: SEED_FEEDBACK.length, issues: THEMES.length, supports: 12 });
    });

    describe('more than one person reporting', () => {
      it('puts every request of a theme on one issue, with a report count that matches its feedback rows', async () => {
        await seedDatabase(pool, NOW);

        const { rows } = await pool.query(
          `SELECT i.title, i.feedback_count, count(f.id)::int AS feedback_rows
           FROM issues i LEFT JOIN feedback f ON f.issue_id = i.id
           GROUP BY i.id`,
        );
        expect(rows.every((row) => row.feedback_count === row.feedback_rows)).toBe(true);

        const expected = (group: string) => SEED_FEEDBACK.filter((f) => f.group === group).length;
        expect((await seededIssue('perf')).feedback_count).toBe(expected('perf'));
        expect((await seededIssue('perf')).feedback_count).toBe(7);
        expect((await seededIssue('sso')).feedback_count).toBe(5);
      });

      it('has reports from several different people on the slow-dashboards issue', async () => {
        await seedDatabase(pool, NOW);

        const { rows } = await pool.query<{ people: number }>(
          `SELECT count(DISTINCT f.submitter_name)::int AS people
           FROM feedback f JOIN issues i ON i.id = f.issue_id WHERE i.title = $1`,
          [titleOf('perf')],
        );
        expect(rows[0]!.people).toBeGreaterThanOrEqual(5);
      });

      it('keeps unrelated one-off requests as their own single-report issues', async () => {
        await seedDatabase(pool, NOW);

        for (const group of ['noise', 'billing', 'typo', 'vague']) {
          expect((await seededIssue(group)).feedback_count).toBe(1);
        }
      });
    });

    describe('"Me too"', () => {
      it('adds demand: one report each plus half a point per "Me too"', async () => {
        await seedDatabase(pool, NOW);

        const expectedDemand: Record<string, number> = {
          perf: 8.5,
          sso: 6,
          notifications: 6,
          export_data: 5.5,
          dark_mode: 4.5,
          mobile: 4.5,
          noise: 1,
        };
        for (const [group, demand] of Object.entries(expectedDemand)) {
          expect((await seededIssue(group)).demand_score).toBe(demand);
        }
        expect((await seededIssue('perf')).support_count).toBe(3);
        expect((await seededIssue('noise')).support_count).toBe(0);
      });

      it('is never added by the person who reported the issue', async () => {
        await seedDatabase(pool, NOW);

        const { rows } = await pool.query(
          `SELECT s.issue_id, s.user_id FROM issue_support s
           JOIN feedback f ON f.issue_id = s.issue_id AND f.user_id = s.user_id`,
        );
        expect(rows).toEqual([]);
      });

      it('includes a PM supporting an issue, like any other logged-in user', async () => {
        await seedDatabase(pool, NOW);

        const { rows } = await pool.query(
          `SELECT count(*)::int AS n FROM issue_support s JOIN users u ON u.id = s.user_id WHERE u.role = 'admin'`,
        );
        expect(rows[0].n).toBeGreaterThanOrEqual(1);
      });
    });

    describe('statuses and priorities', () => {
      it('spreads the main themes over different statuses and priorities', async () => {
        await seedDatabase(pool, NOW);

        const expected: Record<string, [status: string, priority: string | null]> = {
          perf: ['IN_PROGRESS', 'HIGH'],
          sso: ['PLANNED', 'HIGH'],
          export_data: ['IN_BACKLOG', 'MED'],
          dark_mode: ['SHIPPED', 'MED'],
          notifications: ['UNDER_REVIEW', null],
          noise: ['DECLINED', 'LOW'],
        };
        for (const [group, [status, priority]] of Object.entries(expected)) {
          const issue = await seededIssue(group);
          expect([group, issue.status, issue.priority]).toEqual([group, status, priority]);
        }
      });

      it('leaves every other theme new and unprioritized', async () => {
        await seedDatabase(pool, NOW);
        const withState = ['perf', 'sso', 'export_data', 'dark_mode', 'notifications', 'noise'];

        for (const group of THEMES.filter((g) => !withState.includes(g))) {
          const issue = await seededIssue(group);
          expect([group, issue.status, issue.priority]).toEqual([group, 'NEW', null]);
        }
      });
    });

    describe('tickets', () => {
      it('gives exactly the SSO and CSV-export issues a mock ticket, in the mock provider\'s own format', async () => {
        await seedDatabase(pool, NOW);
        const provider = createMockTicketProvider();

        const { rows } = await pool.query<{ title: string }>('SELECT title FROM issues WHERE jira_key IS NOT NULL ORDER BY title');
        expect(rows.map((row) => row.title)).toEqual([titleOf('export_data'), titleOf('sso')].sort());

        for (const group of ['sso', 'export_data']) {
          const issue = await seededIssue(group);
          const ticket = await provider.createEpic({ id: issue.id, title: issue.title });
          expect({ key: issue.jira_key, url: issue.jira_url }).toEqual(ticket);
        }
      });

      it('sets a target date in the future for each ticket', async () => {
        await seedDatabase(pool, NOW);

        expect((await seededIssue('sso')).target_date).toBe('2027-01-16');
        expect((await seededIssue('export_data')).target_date).toBe('2027-02-15');
      });
    });

    it('stores counts that a Refresh would leave unchanged', async () => {
      await seedDatabase(pool, NOW);

      expect(await recomputeIssueCounts(pool)).toEqual({ checked: THEMES.length, changed: 0 });
    });

    it('dates an issue from its first request to its latest one', async () => {
      await seedDatabase(pool, NOW);

      const issue = await seededIssue('perf');
      const ages = SEED_FEEDBACK.filter((f) => f.group === 'perf').map((f) => f.daysAgo);
      const ageDays = (date: Date) => (NOW.getTime() - date.getTime()) / MS_PER_DAY;

      // Index and minute offsets spread requests apart, so each age is the whole day plus a little.
      expect(ageDays(issue.created_at)).toBeGreaterThanOrEqual(Math.max(...ages));
      expect(ageDays(issue.created_at)).toBeLessThan(Math.max(...ages) + 1);
      expect(ageDays(issue.updated_at)).toBeGreaterThanOrEqual(Math.min(...ages));
      expect(ageDays(issue.updated_at)).toBeLessThan(Math.min(...ages) + 1);
    });

    it('links named submissions to their user and leaves anonymous ones without a user', async () => {
      await seedDatabase(pool, NOW);

      const { rows } = await pool.query<{ submitter_name: string; user_name: string | null }>(
        `SELECT f.submitter_name, u.name AS user_name
         FROM feedback f LEFT JOIN users u ON u.id = f.user_id
         WHERE f.title IN ('Dashboards take forever to load since last update', 'app is SLOW')
         ORDER BY f.submitter_name`,
      );
      expect(rows).toEqual([
        { submitter_name: 'Anonymous', user_name: null },
        { submitter_name: 'Elena Rossi', user_name: 'Elena Rossi' },
      ]);
    });
  });
});
