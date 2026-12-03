import type { Queryable } from '../db/pool.js';

// The primary key (issue_id, user_id) allows one "Me too" per user, so adding twice is a no-op.
export const addSupport = async (db: Queryable, issueId: number, userId: number): Promise<void> => {
  await db.query(
    'INSERT INTO issue_support (issue_id, user_id) VALUES ($1, $2) ON CONFLICT DO NOTHING',
    [issueId, userId],
  );
};

export const removeSupport = async (db: Queryable, issueId: number, userId: number): Promise<void> => {
  await db.query('DELETE FROM issue_support WHERE issue_id = $1 AND user_id = $2', [issueId, userId]);
};
