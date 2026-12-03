import type { Queryable } from '../db/pool.js';
import type { Note } from '../types.js';

// The author's name is joined in so the UI can show who wrote each note without a second request.
const NOTE_COLUMNS = `n.id, n.user_id AS "userId", u.name AS "authorName", n.note, n.created_at AS "createdAt"`;

export const insertNote = async (
  db: Queryable,
  input: { issueId: number; userId: number; note: string },
): Promise<Note> => {
  const { rows } = await db.query<Note>(
    `WITH inserted AS (
       INSERT INTO notes (issue_id, user_id, note) VALUES ($1, $2, $3) RETURNING *
     )
     SELECT ${NOTE_COLUMNS} FROM inserted n JOIN users u ON u.id = n.user_id`,
    [input.issueId, input.userId, input.note],
  );
  return rows[0]!;
};

// Oldest first, so the notes read as a conversation. Soft-deleted notes are hidden.
export const listNotes = async (db: Queryable, issueId: number): Promise<Note[]> => {
  const { rows } = await db.query<Note>(
    `SELECT ${NOTE_COLUMNS} FROM notes n JOIN users u ON u.id = n.user_id
     WHERE n.issue_id = $1 AND n.deleted_at IS NULL
     ORDER BY n.created_at, n.id`,
    [issueId],
  );
  return rows;
};
