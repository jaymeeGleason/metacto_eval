import { ERROR_CODES, HTTP_STATUS } from '../constants.js';
import type { Db, Queryable } from '../db/pool.js';
import { withTransaction } from '../db/transaction.js';
import { AppError } from '../errors.js';
import {
  countIssues,
  countIssuesByStatus,
  findIssueById,
  listIssues as queryIssues,
  touchIssue,
  updateIssue,
} from '../repositories/issueRepo.js';
import { insertNote, listNotes } from '../repositories/noteRepo.js';
import { listSupportedIssueIds } from '../repositories/supportRepo.js';
import type { AuthUser, Issue, IssueChanges, IssueFilters, IssueList, Note } from '../types.js';

const notFound = (issueId: number): AppError =>
  new AppError(HTTP_STATUS.NOT_FOUND, ERROR_CODES.NOT_FOUND, `Issue ${issueId} not found`);

// Shared by every service that works on one issue, so a missing issue is always the same 404.
export const getIssueOrThrow = async (db: Queryable, issueId: number): Promise<Issue> => {
  const issue = await findIssueById(db, issueId);
  if (!issue) throw notFound(issueId);
  return issue;
};

export const listIssues = async (pool: Db, filters: IssueFilters, user?: AuthUser): Promise<IssueList> => {
  // Three views of the same table, built from the same filter rules:
  // the filtered list, the unfiltered total, and per-status counts that ignore the status filter.
  // The fourth is the viewer's own "Me too" set, so the UI can show which buttons are pressed.
  const [issues, total, statusCounts, supportedIssueIds] = await Promise.all([
    queryIssues(pool, filters),
    countIssues(pool, { includeArchived: filters.includeArchived }),
    countIssuesByStatus(pool, { ...filters, statuses: undefined }),
    user ? listSupportedIssueIds(pool, user.id) : [],
  ]);
  return { issues, total, statusCounts, supportedIssueIds };
};

export const getIssueDetail = async (pool: Db, issueId: number): Promise<{ issue: Issue; notes: Note[] }> => ({
  issue: await getIssueOrThrow(pool, issueId),
  notes: await listNotes(pool, issueId),
});

// A PM edit. PMs may set any status in any direction; only automatic changes (tickets) follow the
// "never move backwards" rule in statusRules.
export const changeIssue = async (pool: Db, issueId: number, changes: IssueChanges): Promise<Issue> => {
  const issue = await updateIssue(pool, issueId, changes);
  if (!issue) throw notFound(issueId);
  return issue;
};

export const addIssueNote = (pool: Db, issueId: number, author: AuthUser, note: string): Promise<Note> =>
  withTransaction(pool, async (client) => {
    await getIssueOrThrow(client, issueId);
    const saved = await insertNote(client, { issueId, userId: author.id, note });
    // A note is activity on the issue, so it counts as an update.
    await touchIssue(client, issueId);
    return saved;
  });
