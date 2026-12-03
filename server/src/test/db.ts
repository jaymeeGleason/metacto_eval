import { PGlite } from '@electric-sql/pglite';
import type { Db } from '../db/pool.js';
import { runMigrations } from '../db/migrate.js';

// Just enough of pg's result for the app and the tests: they only read `rows`.
interface Result {
  rows: any[]; // eslint-disable-line @typescript-eslint/no-explicit-any
}

const runQuery = async (db: PGlite, sql: string, params?: unknown[]): Promise<Result> => {
  // PGlite's query() accepts one statement at a time, but our migration files hold many.
  // pg runs a parameterless string as-is, so mirror that with exec(), which allows several.
  if (params === undefined) {
    const results = await db.exec(sql);
    return { rows: results.at(-1)?.rows ?? [] };
  }
  return { rows: (await db.query(sql, params)).rows };
};

// Wraps PGlite (a real Postgres engine compiled to WASM, running inside the test process) with the
// small part of the pg.Pool interface the app uses. Tests therefore run the real SQL, the real
// migrations, and the real partitioned table, with no Docker and no shared database to go stale.
const asPool = (db: PGlite): Db => {
  const client = { query: (sql: string, params?: unknown[]) => runQuery(db, sql, params), release: () => undefined };
  return {
    query: client.query,
    // PGlite has one connection, so "checking out a client" just hands back the same one.
    connect: async () => client,
    end: () => db.close(),
  } as unknown as Db;
};

// A brand-new, empty, in-memory database with all migrations applied. Each call is fully isolated.
export const createFreshTestPool = async (): Promise<Db> => {
  const pool = asPool(new PGlite());
  await runMigrations(pool);
  return pool;
};
