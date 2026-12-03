import { Router } from 'express';
import { API_ROUTES } from '../constants.js';
import type { Db } from '../db/pool.js';
import { listIssues } from '../services/issueService.js';
import { listIssuesQuerySchema } from '../validation.js';

export const issuesRouter = (db: Db): Router => {
  const router = Router();

  router.get(API_ROUTES.ISSUES, async (req, res) => {
    const query = listIssuesQuerySchema.parse(req.query);
    res.json(
      await listIssues(db, {
        statuses: query.status,
        priorities: query.priority,
        updatedFrom: query.updated_from,
        updatedTo: query.updated_to,
        includeArchived: query.include_archived,
      }),
    );
  });

  return router;
};
