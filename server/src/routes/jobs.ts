import { Router } from 'express';
import { API_ROUTES } from '../constants.js';
import type { Db } from '../db/pool.js';
import { requireAdmin } from '../middleware/identity.js';
import { getLastRefresh, runRefresh } from '../services/jobService.js';

const REFRESH_PATH = `${API_ROUTES.JOBS}/refresh`;

export const jobsRouter = (db: Db): Router => {
  const router = Router();

  // "Refresh now". Runs inline and returns the result; there is no scheduler.
  router.post(REFRESH_PATH, requireAdmin, async (_req, res) => {
    res.json({ run: await runRefresh(db) });
  });

  // Everyone can see when it last ran.
  router.get(REFRESH_PATH, async (_req, res) => {
    res.json({ lastRun: await getLastRefresh(db) });
  });

  return router;
};
