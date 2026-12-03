import pg from 'pg';
import { runMigrations } from '../db/migrate.js';

// Tests use their own database in the same Postgres, so they can never touch dev data.
const TEST_DB_NAME = 'feedback_test';
const baseUrl = process.env.TEST_DATABASE_URL_BASE ?? 'postgres://feedback:feedback@localhost:5433';

const ADMIN_URL = `${baseUrl}/postgres`;
const TEST_URL = `${baseUrl}/${TEST_DB_NAME}`;

export const isPostgresAvailable = async (): Promise<boolean> => {
  const admin = new pg.Client({ connectionString: ADMIN_URL, connectionTimeoutMillis: 1500 });
  try {
    await admin.connect();
    return true;
  } catch {
    return false;
  } finally {
    await admin.end().catch(() => undefined);
  }
};

// Creates the test database if needed, wipes it, and applies all migrations from scratch.
export const createFreshTestPool = async (): Promise<pg.Pool> => {
  const admin = new pg.Client({ connectionString: ADMIN_URL });
  await admin.connect();
  try {
    const { rowCount } = await admin.query('SELECT 1 FROM pg_database WHERE datname = $1', [TEST_DB_NAME]);
    if (!rowCount) await admin.query(`CREATE DATABASE ${TEST_DB_NAME}`);
  } finally {
    await admin.end();
  }

  const pool = new pg.Pool({ connectionString: TEST_URL });
  await pool.query('DROP SCHEMA public CASCADE');
  await pool.query('CREATE SCHEMA public');
  await runMigrations(pool);
  return pool;
};
