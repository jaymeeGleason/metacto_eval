import type { Queryable } from '../db/pool.js';
import type { AuthUser } from '../types.js';

export const findUserById = async (db: Queryable, id: number): Promise<AuthUser | null> => {
  const { rows } = await db.query<AuthUser>('SELECT id, name, role FROM users WHERE id = $1', [id]);
  return rows[0] ?? null;
};

export const listUsers = async (db: Queryable): Promise<AuthUser[]> => {
  const { rows } = await db.query<AuthUser>('SELECT id, name, role FROM users ORDER BY id');
  return rows;
};
