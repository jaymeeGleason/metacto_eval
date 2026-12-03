import type { IssueStatus, Priority, UserRole } from '../constants.js';
import type { Queryable } from '../db/pool.js';

// A fixed date in the past, used as an issue's updated_at so tests can tell "changed" from "untouched".
export const LONG_AGO = '2020-01-01T00:00:00.000Z';

export const insertUser = async (db: Queryable, name = 'Test User', role: UserRole = 'user'): Promise<number> => {
  const { rows } = await db.query<{ id: number }>(
    'INSERT INTO users (name, role) VALUES ($1, $2) RETURNING id',
    [name, role],
  );
  return rows[0]!.id;
};

// The two kinds of caller almost every API test needs: one PM and one regular user.
export const insertPmAndUser = async (db: Queryable): Promise<{ pmId: number; userId: number }> => ({
  pmId: await insertUser(db, 'Pat PM', 'admin'),
  userId: await insertUser(db, 'Uma User', 'user'),
});

export interface IssueFixture {
  title?: string;
  status?: IssueStatus;
  priority?: Priority | null;
  demandScore?: number;
  // Stored as-is (not recomputed), so a test can plant a wrong value for Refresh to fix.
  feedbackCount?: number;
  jiraKey?: string;
  updatedAt?: string;
  archived?: boolean;
}

// Only the columns a test cares about; everything else uses the table defaults.
export const insertIssue = async (db: Queryable, fixture: IssueFixture = {}): Promise<number> => {
  const { rows } = await db.query<{ id: number }>(
    `INSERT INTO issues (title, description, status, priority, demand_score, feedback_count, jira_key,
                         updated_at, archived_at)
     VALUES ($1, $1, COALESCE($2, 'NEW'), $3, COALESCE($4::numeric, 0), COALESCE($5::int, 0), $6,
             COALESCE($7::timestamptz, now()), CASE WHEN $8 THEN now() END)
     RETURNING id`,
    [
      fixture.title ?? 'An issue',
      fixture.status ?? null,
      fixture.priority ?? null,
      fixture.demandScore ?? null,
      fixture.feedbackCount ?? null,
      fixture.jiraKey ?? null,
      fixture.updatedAt ?? null,
      fixture.archived ?? false,
    ],
  );
  return rows[0]!.id;
};

export interface FeedbackFixture {
  issueId: number;
  title?: string;
  createdAt?: string;
  archived?: boolean;
}

export const insertFeedbackRow = async (db: Queryable, fixture: FeedbackFixture): Promise<number> => {
  const { rows } = await db.query<{ id: number }>(
    `INSERT INTO feedback (issue_id, title, description, created_at, archived_at)
     VALUES ($1, $2, $2, COALESCE($3::timestamptz, now()), CASE WHEN $4 THEN now() END)
     RETURNING id`,
    [fixture.issueId, fixture.title ?? 'A request', fixture.createdAt ?? null, fixture.archived ?? false],
  );
  return rows[0]!.id;
};

export interface NoteFixture {
  issueId: number;
  userId: number;
  note?: string;
  createdAt?: string;
  deleted?: boolean;
}

export const insertNote = async (db: Queryable, fixture: NoteFixture): Promise<number> => {
  const { rows } = await db.query<{ id: number }>(
    `INSERT INTO notes (issue_id, user_id, note, created_at, deleted_at)
     VALUES ($1, $2, $3, COALESCE($4::timestamptz, now()), CASE WHEN $5 THEN now() END)
     RETURNING id`,
    [fixture.issueId, fixture.userId, fixture.note ?? 'A note', fixture.createdAt ?? null, fixture.deleted ?? false],
  );
  return rows[0]!.id;
};

export const insertSupport = async (db: Queryable, issueId: number, userId: number): Promise<void> => {
  await db.query('INSERT INTO issue_support (issue_id, user_id) VALUES ($1, $2)', [issueId, userId]);
};

// Reads updated_at straight from the table (as ISO text), so tests do not depend on an endpoint to check it.
export const readUpdatedAt = async (db: Queryable, issueId: number): Promise<string> => {
  const { rows } = await db.query<{ updated_at: Date }>('SELECT updated_at FROM issues WHERE id = $1', [issueId]);
  return rows[0]!.updated_at.toISOString();
};

// Puts updated_at back to LONG_AGO, so a later "was it bumped?" check starts from a known value.
export const resetUpdatedAt = (db: Queryable, issueId: number): Promise<unknown> =>
  db.query('UPDATE issues SET updated_at = $1 WHERE id = $2', [LONG_AGO, issueId]);

export const truncateAll = (db: Queryable): Promise<unknown> =>
  db.query('TRUNCATE job_runs, issue_support, notes, feedback, issues, users RESTART IDENTITY CASCADE');
