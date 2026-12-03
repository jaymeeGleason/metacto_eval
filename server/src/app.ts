import express from 'express';
import type { Express } from 'express';
import type { Config } from './config.js';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js';
import { healthRouter } from './routes/health.js';

// Built from a config object (not process.env) so tests can create isolated apps.
export function createApp(config: Config): Express {
  const app = express();
  app.use(express.json());
  app.use(healthRouter(config));
  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
}
