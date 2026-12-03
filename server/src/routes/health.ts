import { Router } from 'express';
import type { Config } from '../config.js';
import { API_ROUTES, HTTP_STATUS } from '../constants.js';
import type { Queryable } from '../db/pool.js';

type DatabaseStatus = 'ok' | 'unreachable';

const checkDatabase = async (db: Queryable): Promise<DatabaseStatus> => {
  try {
    await db.query('SELECT 1');
    return 'ok';
  } catch {
    return 'unreachable';
  }
};

// Readiness check: 503 when the database is down, so a load balancer or the client's retry kicks in.
// aiMode is included so the UI can show a clear "MOCK AI" banner.
export const healthRouter = (config: Config, db: Queryable): Router => {
  const router = Router();
  router.get(API_ROUTES.HEALTH, async (_req, res) => {
    const database = await checkDatabase(db);
    const isOk = database === 'ok';
    res
      .status(isOk ? HTTP_STATUS.OK : HTTP_STATUS.SERVICE_UNAVAILABLE)
      .json({ status: isOk ? 'ok' : 'degraded', aiMode: config.aiMode, database });
  });
  return router;
};
