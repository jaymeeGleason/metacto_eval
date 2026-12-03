import type pg from 'pg';
import { MS_PER_DAY, MS_PER_MINUTE } from '../../constants.js';
import { SEED_FEEDBACK } from './feedback.js';
import { SEED_USERS } from './users.js';

export interface SeedSummary {
  users: number;
  feedback: number;
  issues: number;
}

// Spreads same-day requests apart so created_at values are distinct and the order is stable.
const MINUTES_BETWEEN_ROWS = 7;

// Wipes all app data and reloads users, feedback, and one issue per request.
//
// STUB: the one-issue-per-request step below exists only so the UI has data to show before the
// AI triage pipeline exists. The triage chunk replaces it, so duplicates get grouped into shared issues.
export const seedDatabase = async (pool: pg.Pool, now: Date = new Date()): Promise<SeedSummary> => {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query(
      'TRUNCATE issue_support, notes, feedback, issues, users RESTART IDENTITY CASCADE',
    );

    const userIdsByName = new Map<string, number>();
    for (const user of SEED_USERS) {
      const { rows } = await client.query<{ id: number }>(
        'INSERT INTO users (name, role) VALUES ($1, $2) RETURNING id',
        [user.name, user.role],
      );
      userIdsByName.set(user.name, rows[0]!.id);
    }

    for (const [index, item] of SEED_FEEDBACK.entries()) {
      const createdAt = new Date(now.getTime() - item.daysAgo * MS_PER_DAY - index * MINUTES_BETWEEN_ROWS * MS_PER_MINUTE);
      const userId = item.userName ? (userIdsByName.get(item.userName) ?? null) : null;

      // updated_at starts equal to created_at, so the "last updated" filter works from day one.
      const { rows } = await client.query<{ id: number }>(
        `INSERT INTO issues (title, description, feedback_count, demand_score, created_at, updated_at)
         VALUES ($1, $2, 1, 1, $3, $3) RETURNING id`,
        [item.title, item.description, createdAt],
      );
      await client.query(
        `INSERT INTO feedback (user_id, submitter_name, issue_id, title, description, created_at, updated_at)
         VALUES ($1, $2, $3, $4, $5, $6, $6)`,
        [userId, item.submitterName, rows[0]!.id, item.title, item.description, createdAt],
      );
    }

    await client.query('COMMIT');
    return { users: SEED_USERS.length, feedback: SEED_FEEDBACK.length, issues: SEED_FEEDBACK.length };
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
};
