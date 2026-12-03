import * as shared from '@feedback/shared';
import { describe, expect, it } from 'vitest';
import * as constants from './constants.js';
import type { SubmitResult } from './services/feedbackService.js';
import type {
  AuthUser,
  Feedback,
  Issue,
  IssueList,
  JobRun,
  Note,
  TicketBatchResult,
} from './types.js';
import type {
  addNoteSchema,
  createTicketsSchema,
  patchIssueSchema,
  submitFeedbackSchema,
} from './validation.js';
import type { z } from 'zod';

// The server keeps Dates internally, but JSON turns them into strings. Wire<T> is "T after JSON".
type Wire<T> = T extends Date
  ? string
  : T extends readonly (infer U)[]
    ? Wire<U>[]
    : T extends object
      ? { [K in keyof T]: Wire<T[K]> }
      : T;

type Equal<A, B> = (<T>() => T extends A ? 1 : 2) extends <T>() => T extends B ? 1 : 2 ? true : false;
type Assert<T extends true> = T;

// Compile-time contract: `npm run typecheck` fails if the server and the shared package disagree about
// the shape of anything that crosses the network. Add a field on one side only and this stops compiling.
export type ContractChecks = [
  Assert<Equal<Wire<AuthUser>, shared.User>>,
  Assert<Equal<Wire<Issue>, shared.Issue>>,
  Assert<Equal<Wire<Feedback>, shared.Feedback>>,
  Assert<Equal<Wire<Note>, shared.Note>>,
  Assert<Equal<Wire<JobRun>, shared.JobRun>>,
  Assert<Equal<Wire<IssueList>, shared.IssueList>>,
  Assert<Equal<Wire<SubmitResult>, shared.SubmitFeedbackResponse>>,
  Assert<Equal<Wire<TicketBatchResult>, shared.TicketBatchResult>>,
  Assert<Equal<Wire<{ issue: Issue; notes: Note[] }>, shared.IssueDetail>>,
  Assert<Equal<Wire<{ users: AuthUser[] }>, shared.UsersResponse>>,
  Assert<Equal<Wire<{ feedback: Feedback[] }>, shared.FeedbackListResponse>>,
  Assert<Equal<Wire<{ issue: Issue }>, shared.IssueResponse>>,
  Assert<Equal<z.infer<typeof submitFeedbackSchema>, shared.SubmitFeedbackRequest>>,
  Assert<Equal<z.infer<typeof patchIssueSchema>, shared.PatchIssueRequest>>,
  Assert<Equal<z.infer<typeof addNoteSchema>, shared.AddNoteRequest>>,
  Assert<Equal<z.infer<typeof createTicketsSchema>, shared.CreateTicketsRequest>>,
];

describe('shared contract', () => {
  // Same array object, not a copy, so the two sides cannot drift apart.
  it.each([
    'USER_ROLES',
    'PRIORITIES',
    'ISSUE_STATUSES',
    'AI_MODES',
    'AI_SOURCES',
    'PRIORITY_FILTER_VALUES',
    'TICKET_SKIP_REASONS',
    'API_ROUTES',
    'ERROR_CODES',
  ] as const)('server constants re-export the shared %s', (name) => {
    expect(shared[name]).toBeDefined();
    expect(constants[name]).toBe(shared[name]);
  });

  it.each([
    'UNSET_PRIORITY',
    'ANONYMOUS_NAME',
    'USER_ID_HEADER',
    'SUPPORT_WEIGHT',
    'FEEDBACK_TITLE_MAX',
    'FEEDBACK_DESCRIPTION_MAX',
    'SUBMITTER_NAME_MAX',
    'NOTE_MAX',
    'DEFAULT_ISSUE_STATUS',
  ] as const)('server constants re-export the shared %s', (name) => {
    expect(shared[name]).toBeDefined();
    expect(constants[name]).toBe(shared[name]);
  });
});
