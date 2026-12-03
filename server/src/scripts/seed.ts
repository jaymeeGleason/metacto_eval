import { loadConfig } from '../config.js';
import { runMigrations } from '../db/migrate.js';
import { createPool } from '../db/pool.js';
import { seedDatabase } from '../db/seed/seed.js';
import { logger } from '../logger.js';

const pool = createPool(loadConfig().databaseUrl);
try {
  // Seeding needs the schema, so make sure it is current first.
  await runMigrations(pool);
  const summary = await seedDatabase(pool);
  logger.info('Seeded database', { ...summary });
} finally {
  await pool.end();
}
