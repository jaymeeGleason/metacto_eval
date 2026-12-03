import { ERROR_CODES, HTTP_STATUS, TICKET_SKIP_REASONS } from '../constants.js';
import type { Db } from '../db/pool.js';
import { withTransaction } from '../db/transaction.js';
import { AppError } from '../errors.js';
import { findIssuesByIds, updateIssue } from '../repositories/issueRepo.js';
import type { TicketProvider } from '../tickets/ticketProvider.js';
import type { Issue, SkippedTicket, TicketBatchResult } from '../types.js';
import { statusAfterTicket } from './statusRules.js';

// Creates an epic for each issue that can take one. Archived issues and issues that already have a
// ticket are skipped (and reported), not failed, so a PM can select a mixed list and press one button.
export const createTickets = async (
  pool: Db,
  provider: TicketProvider,
  request: { issueIds: number[]; targetDate: string },
): Promise<TicketBatchResult> => {
  const ids = [...new Set(request.issueIds)];
  const issuesById = new Map((await findIssuesByIds(pool, ids)).map((issue) => [issue.id, issue]));

  const missing = ids.filter((id) => !issuesById.has(id));
  if (missing.length > 0) {
    throw new AppError(HTTP_STATUS.NOT_FOUND, ERROR_CODES.NOT_FOUND, `Issues not found: ${missing.join(', ')}`);
  }

  const eligible: Issue[] = [];
  const skipped: SkippedTicket[] = [];
  for (const id of ids) {
    const issue = issuesById.get(id)!;
    if (issue.archivedAt) skipped.push({ issueId: id, reason: TICKET_SKIP_REASONS.ARCHIVED });
    else if (issue.jiraKey) skipped.push({ issueId: id, reason: TICKET_SKIP_REASONS.ALREADY_HAS_TICKET });
    else eligible.push(issue);
  }

  // The provider is called before the transaction opens: a real Jira call is a slow network request
  // and must not hold a database connection. Cost: if saving then fails, a ticket exists with no
  // issue pointing at it (harmless for the mock, a cleanup job for a real provider).
  const tickets = await Promise.all(eligible.map((issue) => provider.createEpic(issue)));

  const created = await withTransaction(pool, async (client) => {
    const saved: Issue[] = [];
    for (const [index, issue] of eligible.entries()) {
      const updated = await updateIssue(client, issue.id, {
        status: statusAfterTicket(issue.status),
        ticket: { ...tickets[index]!, targetDate: request.targetDate },
      });
      saved.push(updated!);
    }
    return saved;
  });

  return { created, skipped };
};
