import type { IssueStatus, Priority, UserRole } from '../constants.js';
import type { Queryable } from '../db/pool.js';

export const insertUser = async (db: Queryable, name = 'Test User', role: UserRole = 'user'): Promise<number> => {
  const { rows } = await db.query<{ id: number }>(
    'INSERT INTO users (name, role) VALUES ($1, $2) RETURNING id',
    [name, role],
  );
  return rows[0]!.id;
};

export interface IssueFixture {
  title?: string;
  status?: IssueStatus;
  priority?: Priority | null;
  demandScore?: number;
  updatedAt?: string;
  archived?: boolean;
}

// Only the columns a test cares about; everything else uses the table defaults.
export const insertIssue = async (db: Queryable, fixture: IssueFixture = {}): Promise<number> => {
  const { rows } = await db.query<{ id: number }>(
    `INSERT INTO issues (title, description, status, priority, demand_score, updated_at, archived_at)
     VALUES ($1, $1, COALESCE($2, 'NEW'), $3, COALESCE($4::numeric, 0), COALESCE($5::timestamptz, now()),
             CASE WHEN $6 THEN now() END)
     RETURNING id`,
    [
      fixture.title ?? 'An issue',
      fixture.status ?? null,
      fixture.priority ?? null,
      fixture.demandScore ?? null,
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

export const truncateAll = (db: Queryable): Promise<unknown> =>
  db.query('TRUNCATE issue_support, notes, feedback, issues, users RESTART IDENTITY CASCADE');
