import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { logger } from '../logger.js';
import type { Db } from './pool.js';
import { withTransaction } from './transaction.js';

const MIGRATIONS_DIR = path.join(import.meta.dirname, 'migrations');
const MIGRATIONS_TABLE = 'schema_migrations';

// Applies each .sql file in name order, once, each in its own transaction.
// Plain SQL files and no library: there are only a few migrations and the SQL is the documentation.
export const runMigrations = async (pool: Db): Promise<string[]> => {
  await pool.query(
    `CREATE TABLE IF NOT EXISTS ${MIGRATIONS_TABLE} (
       name text PRIMARY KEY,
       applied_at timestamptz NOT NULL DEFAULT now()
     )`,
  );

  const applied = new Set(
    (await pool.query<{ name: string }>(`SELECT name FROM ${MIGRATIONS_TABLE}`)).rows.map((r) => r.name),
  );
  const files = (await readdir(MIGRATIONS_DIR)).filter((f) => f.endsWith('.sql')).sort();
  const newlyApplied: string[] = [];

  for (const file of files) {
    if (applied.has(file)) continue;

    const sql = await readFile(path.join(MIGRATIONS_DIR, file), 'utf8');
    await withTransaction(pool, async (client) => {
      await client.query(sql);
      await client.query(`INSERT INTO ${MIGRATIONS_TABLE} (name) VALUES ($1)`, [file]);
    });
    newlyApplied.push(file);
    logger.info('Applied migration', { file });
  }

  return newlyApplied;
};
