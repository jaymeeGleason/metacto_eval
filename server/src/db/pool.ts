import pg from 'pg';
import { DB_CONNECTION_TIMEOUT_MS } from '../constants.js';

// The smallest slice of the pool that callers need. Lets tests pass a tiny fake.
export interface Db {
  query(sql: string): Promise<unknown>;
}

export const createPool = (databaseUrl: string): pg.Pool =>
  new pg.Pool({ connectionString: databaseUrl, connectionTimeoutMillis: DB_CONNECTION_TIMEOUT_MS });
