import { Router } from 'express';
import { API_ROUTES } from '../constants.js';
import type { Db } from '../db/pool.js';
import { listUsers } from '../repositories/userRepo.js';

// Feeds the fake-login dropdown.
export const usersRouter = (db: Db): Router => {
  const router = Router();
  router.get(API_ROUTES.USERS, async (_req, res) => {
    res.json({ users: await listUsers(db) });
  });
  return router;
};
