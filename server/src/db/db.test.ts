import type pg from 'pg';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  ISSUE_STATUSES,
  MS_PER_DAY,
  PRIORITIES,
  USER_ROLES,
} from '../constants.js';
import { createFreshTestPool, isPostgresAvailable } from '../test/db.js';
import { runMigrations } from './migrate.js';
import { SEED_FEEDBACK } from './seed/feedback.js';
import { seedDatabase } from './seed/seed.js';
import { SEED_USERS } from './seed/users.js';

// These need the Postgres container: `npm run db:up`. Without it they show as skipped, not passed.
const postgresIsUp = await isPostgresAvailable();

describe.skipIf(!postgresIsUp)('database (requires Postgres: npm run db:up)', () => {
  let pool: pg.Pool;

  beforeAll(async () => {
    pool = await createFreshTestPool();
  });

  afterAll(async () => {
    await pool.end();
  });

  beforeEach(async () => {
    await pool.query('TRUNCATE issue_support, notes, feedback, issues, users RESTART IDENTITY CASCADE');
  });

  const insertUser = async (name = 'Test User', role = 'user'): Promise<number> => {
    const { rows } = await pool.query<{ id: number }>(
      'INSERT INTO users (name, role) VALUES ($1, $2) RETURNING id',
      [name, role],
    );
    return rows[0]!.id;
  };

  const insertIssue = async (title = 'An issue'): Promise<number> => {
    const { rows } = await pool.query<{ id: number }>(
      'INSERT INTO issues (title, description) VALUES ($1, $1) RETURNING id',
      [title],
    );
    return rows[0]!.id;
  };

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
      await insertIssue();
      const { rows } = await pool.query<{ created_at: Date; updated_at: Date }>(
        'SELECT created_at, updated_at FROM issues',
      );
      expect(rows[0]!.created_at).toBeInstanceOf(Date);
      expect(rows[0]!.updated_at).toBeInstanceOf(Date);
    });
  });

  describe('constraints', () => {
    it('accept every value in the shared constants (constants and SQL cannot drift)', async () => {
      for (const role of USER_ROLES) await insertUser(`u-${role}`, role);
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
      await expect(insertUser('bad', 'superuser')).rejects.toThrow();
      await expect(
        pool.query(`INSERT INTO issues (title, description, status) VALUES ('t', 'd', 'DONE')`),
      ).rejects.toThrow();
      await expect(
        pool.query(`INSERT INTO issues (title, description, priority) VALUES ('t', 'd', 'URGENT')`),
      ).rejects.toThrow();
    });

    it('default a new issue to status NEW with no priority', async () => {
      await insertIssue();
      const { rows } = await pool.query('SELECT status, priority, feedback_count, demand_score FROM issues');
      expect(rows[0]).toEqual({ status: 'NEW', priority: null, feedback_count: 0, demand_score: '0.00' });
    });

    it('allow only one "Me too" per user per issue', async () => {
      const userId = await insertUser();
      const issueId = await insertIssue();
      await pool.query('INSERT INTO issue_support (issue_id, user_id) VALUES ($1, $2)', [issueId, userId]);

      await expect(
        pool.query('INSERT INTO issue_support (issue_id, user_id) VALUES ($1, $2)', [issueId, userId]),
      ).rejects.toThrow();
    });

    it('keep notes as soft-deletable rows', async () => {
      const userId = await insertUser('PM', 'admin');
      const issueId = await insertIssue();
      await pool.query('INSERT INTO notes (user_id, issue_id, note) VALUES ($1, $2, $3)', [userId, issueId, 'hi']);
      await pool.query('UPDATE notes SET deleted_at = now()');

      const { rows } = await pool.query('SELECT count(*)::int AS n FROM notes');
      expect(rows[0]!.n).toBe(1);
    });
  });

  describe('seedDatabase', () => {
    const NOW = new Date('2026-12-02T12:00:00Z');

    it('loads every user and request, each linked to an issue', async () => {
      const summary = await seedDatabase(pool, NOW);

      expect(summary).toEqual({
        users: SEED_USERS.length,
        feedback: SEED_FEEDBACK.length,
        issues: SEED_FEEDBACK.length,
      });
      const { rows } = await pool.query(
        `SELECT (SELECT count(*)::int FROM users) AS users,
                (SELECT count(*)::int FROM feedback) AS feedback,
                (SELECT count(*)::int FROM feedback WHERE issue_id IS NULL) AS unassigned,
                (SELECT count(*)::int FROM issues WHERE feedback_count = 1 AND demand_score = 1) AS ready_issues`,
      );
      expect(rows[0]).toEqual({
        users: SEED_USERS.length,
        feedback: SEED_FEEDBACK.length,
        unassigned: 0,
        ready_issues: SEED_FEEDBACK.length,
      });
    });

    it('is repeatable: seeding twice gives the same counts, not doubled data', async () => {
      await seedDatabase(pool, NOW);
      await seedDatabase(pool, NOW);

      const { rows } = await pool.query('SELECT count(*)::int AS n FROM feedback');
      expect(rows[0]!.n).toBe(SEED_FEEDBACK.length);
    });

    it('dates requests relative to now and sets issue updated_at equal to created_at', async () => {
      await seedDatabase(pool, NOW);

      const { rows } = await pool.query<{ title: string; created_at: Date; updated_at: Date }>(
        `SELECT title, created_at, updated_at FROM issues WHERE title = 'app is SLOW'`,
      );
      const seed = SEED_FEEDBACK.find((f) => f.title === 'app is SLOW')!;
      const expectedAgeDays = (NOW.getTime() - rows[0]!.created_at.getTime()) / MS_PER_DAY;

      expect(expectedAgeDays).toBeGreaterThanOrEqual(seed.daysAgo);
      expect(expectedAgeDays).toBeLessThan(seed.daysAgo + 1);
      expect(rows[0]!.updated_at).toEqual(rows[0]!.created_at);
    });

    it('links named submissions to their user and leaves anonymous ones without a user', async () => {
      await seedDatabase(pool, NOW);

      const { rows } = await pool.query<{ submitter_name: string; user_name: string | null }>(
        `SELECT f.submitter_name, u.name AS user_name
         FROM feedback f LEFT JOIN users u ON u.id = f.user_id
         WHERE f.title IN ('Dashboards take forever to load since last update', 'app is SLOW')
         ORDER BY f.title`,
      );
      expect(rows).toEqual([
        { submitter_name: 'Anonymous', user_name: null },
        { submitter_name: 'Elena Rossi', user_name: 'Elena Rossi' },
      ]);
    });
  });
});
