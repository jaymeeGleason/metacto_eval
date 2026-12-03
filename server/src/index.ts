import { createApp } from './app.js';
import { loadConfig } from './config.js';
import { createPool } from './db/pool.js';
import { logger } from './logger.js';
import { createMockTicketProvider } from './tickets/mockTicketProvider.js';

const config = loadConfig();
const pool = createPool(config.databaseUrl);
const app = createApp(config, { db: pool, tickets: createMockTicketProvider() });

const server = app.listen(config.port, () => {
  logger.info('API listening', { port: config.port, aiMode: config.aiMode });
});

// Close the HTTP server and the pool so the process exits cleanly on Ctrl+C or a container stop.
const shutdown = () => {
  server.close(() => {
    void pool.end().then(() => process.exit(0));
  });
};
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
