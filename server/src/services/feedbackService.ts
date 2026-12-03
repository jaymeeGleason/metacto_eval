import { ANONYMOUS_NAME } from '../constants.js';
import type { Db } from '../db/pool.js';
import { withTransaction } from '../db/transaction.js';
import { insertFeedback, listFeedbackByIssue } from '../repositories/feedbackRepo.js';
import { recomputeIssueCounts } from '../repositories/issueRepo.js';
import type { AuthUser, Feedback, Issue } from '../types.js';
import type { SubmitFeedbackInput } from '../validation.js';
import { getIssueOrThrow } from './issueService.js';
import { assignToIssue } from './triage.js';

const isAnonymousName = (name: string | undefined): boolean =>
  name === undefined || name.toLowerCase() === ANONYMOUS_NAME.toLowerCase();

export interface SubmitResult {
  feedback: Feedback;
  issue: Issue;
}

// Anonymous is the default: leaving the name out (or typing "Anonymous") stores no user and the name
// "Anonymous", even if someone is logged in. A real name is linked to the logged-in user, if any.
export const submitFeedback = (
  pool: Db,
  input: SubmitFeedbackInput,
  user: AuthUser | undefined,
): Promise<SubmitResult> =>
  withTransaction(pool, async (client) => {
    const anonymous = isAnonymousName(input.submitterName);
    const issueId = await assignToIssue(client, { title: input.title, description: input.description });
    const feedback = await insertFeedback(client, {
      userId: anonymous ? null : (user?.id ?? null),
      submitterName: anonymous ? ANONYMOUS_NAME : input.submitterName!,
      issueId,
      title: input.title,
      description: input.description,
    });
    await recomputeIssueCounts(client, issueId);
    return { feedback, issue: await getIssueOrThrow(client, issueId) };
  });

export const getFeedbackForIssue = async (pool: Db, issueId: number): Promise<Feedback[]> => {
  await getIssueOrThrow(pool, issueId);
  return listFeedbackByIssue(pool, issueId);
};
