import { ERROR_CODES, HTTP_STATUS } from '../constants.js';
import type { Db } from '../db/pool.js';
import { withTransaction } from '../db/transaction.js';
import { AppError } from '../errors.js';
import { recomputeIssueCounts } from '../repositories/issueRepo.js';
import { addSupport, removeSupport } from '../repositories/supportRepo.js';
import type { AuthUser, Issue } from '../types.js';
import { getIssueOrThrow } from './issueService.js';

// "Me too" on or off for the calling user. Both directions are idempotent. The counts are recomputed
// from the rows afterwards, so the score can never drift from what is actually stored.
export const setSupport = (pool: Db, issueId: number, user: AuthUser, supported: boolean): Promise<Issue> =>
  withTransaction(pool, async (client) => {
    const issue = await getIssueOrThrow(client, issueId);
    if (issue.archivedAt) {
      throw new AppError(HTTP_STATUS.CONFLICT, ERROR_CODES.CONFLICT, 'This issue is archived');
    }

    await (supported ? addSupport : removeSupport)(client, issueId, user.id);
    await recomputeIssueCounts(client, issueId);
    return getIssueOrThrow(client, issueId);
  });
