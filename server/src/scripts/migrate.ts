import { loadConfig } from '../config.js';
import { runMigrations } from '../db/migrate.js';
import { createPool } from '../db/pool.js';
import { logger } from '../logger.js';

const pool = createPool(loadConfig().databaseUrl);
try {
  const applied = await runMigrations(pool);
  logger.info('Migrations up to date', { newlyApplied: applied });
} finally {
  await pool.end();
}
