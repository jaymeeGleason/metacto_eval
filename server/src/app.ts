import express from 'express';
import type { Express } from 'express';
import type { Config } from './config.js';
import type { Db } from './db/pool.js';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js';
import { identify } from './middleware/identity.js';
import { feedbackRouter } from './routes/feedback.js';
import { healthRouter } from './routes/health.js';
import { issuesRouter } from './routes/issues.js';
import { usersRouter } from './routes/users.js';

export interface AppDeps {
  db: Db;
}

// Built from a config object and injected dependencies (not process.env or a global pool),
// so tests can create isolated apps with their own database.
export const createApp = (config: Config, { db }: AppDeps): Express => {
  const app = express();
  app.use(express.json());

  // Health comes before identity so a bad X-User-Id header can never hide an outage.
  app.use(healthRouter(config, db));

  app.use(identify(db));
  app.use(usersRouter(db));
  app.use(feedbackRouter(db));
  app.use(issuesRouter(db));

  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
};
