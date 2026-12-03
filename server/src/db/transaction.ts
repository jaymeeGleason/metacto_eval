import type pg from 'pg';
import type { Db } from './pool.js';

// Runs `work` in one transaction: commit on success, roll back if it throws.
export const withTransaction = async <T>(
  pool: Db,
  work: (client: pg.PoolClient) => Promise<T>,
): Promise<T> => {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await work(client);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
};
