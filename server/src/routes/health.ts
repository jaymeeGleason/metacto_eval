import { Router } from 'express';
import type { Config } from '../config.js';
import { API_ROUTES } from '../constants.js';

// aiMode is included so the UI can show a clear "MOCK AI" banner.
export function healthRouter(config: Config): Router {
  const router = Router();
  router.get(API_ROUTES.HEALTH, (_req, res) => {
    res.json({ status: 'ok', aiMode: config.aiMode });
  });
  return router;
}
