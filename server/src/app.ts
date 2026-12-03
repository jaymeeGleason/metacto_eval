import express from 'express';
import type { Express } from 'express';
import type { Config } from './config.js';
import type { Db } from './db/pool.js';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js';
import { healthRouter } from './routes/health.js';

export interface AppDeps {
  db: Db;
}

// Built from a config object and injected dependencies (not process.env or a global pool),
// so tests can create isolated apps with a fake database.
export const createApp = (config: Config, { db }: AppDeps): Express => {
  const app = express();
  app.use(express.json());
  app.use(healthRouter(config, db));
  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
};
