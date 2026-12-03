import { Router } from 'express';
import type { RequestHandler } from 'express';
import { API_ROUTES, HTTP_STATUS } from '../constants.js';
import type { Db } from '../db/pool.js';
import { requireAdmin, requireUser } from '../middleware/identity.js';
import { addIssueNote, changeIssue, getIssueDetail, listIssues } from '../services/issueService.js';
import { setSupport } from '../services/supportService.js';
import { createTickets } from '../services/ticketService.js';
import type { TicketProvider } from '../tickets/ticketProvider.js';
import type { AuthUser } from '../types.js';
import {
  addNoteSchema,
  createTicketsSchema,
  issueIdParamsSchema,
  listIssuesQuerySchema,
  patchIssueSchema,
} from '../validation.js';

const ISSUE_PATH = `${API_ROUTES.ISSUES}/:issueId`;

export const issuesRouter = (db: Db, tickets: TicketProvider): Router => {
  const router = Router();

  router.get(API_ROUTES.ISSUES, async (req, res) => {
    const query = listIssuesQuerySchema.parse(req.query);
    const filters = {
      statuses: query.status,
      priorities: query.priority,
      updatedFrom: query.updated_from,
      updatedTo: query.updated_to,
      includeArchived: query.include_archived,
    };
    res.json(await listIssues(db, filters, req.user));
  });

  // Declared before the /:issueId routes so "tickets" is never read as an issue id.
  router.post(`${API_ROUTES.ISSUES}/tickets`, requireAdmin, async (req, res) => {
    res.json(await createTickets(db, tickets, createTicketsSchema.parse(req.body)));
  });

  router.get(ISSUE_PATH, async (req, res) => {
    const { issueId } = issueIdParamsSchema.parse(req.params);
    res.json(await getIssueDetail(db, issueId));
  });

  router.patch(ISSUE_PATH, requireAdmin, async (req, res) => {
    const { issueId } = issueIdParamsSchema.parse(req.params);
    res.json({ issue: await changeIssue(db, issueId, patchIssueSchema.parse(req.body)) });
  });

  router.post(`${ISSUE_PATH}/notes`, requireAdmin, async (req, res) => {
    const { issueId } = issueIdParamsSchema.parse(req.params);
    const { note } = addNoteSchema.parse(req.body);
    res.status(HTTP_STATUS.CREATED).json({ note: await addIssueNote(db, issueId, req.user!, note) });
  });

  // "Me too". requireUser guarantees req.user is set by the time the handler runs.
  const supportHandler =
    (supported: boolean): RequestHandler =>
    async (req, res) => {
      const { issueId } = issueIdParamsSchema.parse(req.params);
      res.json({ issue: await setSupport(db, issueId, req.user as AuthUser, supported) });
    };
  router.put(`${ISSUE_PATH}/support`, requireUser, supportHandler(true));
  router.delete(`${ISSUE_PATH}/support`, requireUser, supportHandler(false));

  return router;
};
