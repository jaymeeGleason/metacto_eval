import type { Queryable } from '../db/pool.js';
import type { Feedback } from '../types.js';

// id is a bigserial, which node-postgres returns as a string. The cast keeps ids as numbers in the API,
// like issue ids (a request table would need 2 billion rows before int4 overflows).
const FEEDBACK_COLUMNS = `
  id::int AS id, user_id AS "userId", submitter_name AS "submitterName", issue_id AS "issueId",
  title, description, need_statement AS "needStatement",
  created_at AS "createdAt", updated_at AS "updatedAt", archived_at AS "archivedAt"`;

export interface NewFeedback {
  userId: number | null;
  submitterName: string;
  issueId: number;
  title: string;
  description: string;
}

export const insertFeedback = async (db: Queryable, input: NewFeedback): Promise<Feedback> => {
  // created_at and updated_at come from column defaults, so updated_at is filled on create.
  const { rows } = await db.query<Feedback>(
    `INSERT INTO feedback (user_id, submitter_name, issue_id, title, description)
     VALUES ($1, $2, $3, $4, $5)
     RETURNING ${FEEDBACK_COLUMNS}`,
    [input.userId, input.submitterName, input.issueId, input.title, input.description],
  );
  return rows[0]!;
};

// Newest first. Archived feedback is hidden: it no longer counts toward the issue either.
export const listFeedbackByIssue = async (db: Queryable, issueId: number): Promise<Feedback[]> => {
  const { rows } = await db.query<Feedback>(
    `SELECT ${FEEDBACK_COLUMNS} FROM feedback
     WHERE issue_id = $1 AND archived_at IS NULL
     ORDER BY created_at DESC, id DESC`,
    [issueId],
  );
  return rows;
};
