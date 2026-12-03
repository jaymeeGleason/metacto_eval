import pg from 'pg';
import { DB_CONNECTION_TIMEOUT_MS } from '../constants.js';

export type Db = pg.Pool;

// Anything you can run a query on: the pool, or a client inside a transaction.
// Repositories take this, so the same function works in and out of a transaction.
export type Queryable = Pick<pg.ClientBase, 'query'>;

export const createPool = (databaseUrl: string): Db =>
  new pg.Pool({ connectionString: databaseUrl, connectionTimeoutMillis: DB_CONNECTION_TIMEOUT_MS });
