import { Router } from 'express';
import { API_ROUTES, HTTP_STATUS } from '../constants.js';
import type { Db } from '../db/pool.js';
import { getFeedbackForIssue, submitFeedback } from '../services/feedbackService.js';
import { issueIdParamsSchema, submitFeedbackSchema } from '../validation.js';

export const feedbackRouter = (db: Db): Router => {
  const router = Router();

  router.post(API_ROUTES.FEEDBACK, async (req, res) => {
    const input = submitFeedbackSchema.parse(req.body);
    res.status(HTTP_STATUS.CREATED).json(await submitFeedback(db, input, req.user));
  });

  // All the feedback that was rolled up into one issue.
  router.get(`${API_ROUTES.FEEDBACK}/:issueId`, async (req, res) => {
    const { issueId } = issueIdParamsSchema.parse(req.params);
    res.json({ feedback: await getFeedbackForIssue(db, issueId) });
  });

  return router;
};
