import type { Db } from '../db/pool.js';
import { countIssues, countIssuesByStatus, listIssues as queryIssues } from '../repositories/issueRepo.js';
import type { IssueFilters, IssueList } from '../types.js';

export const listIssues = async (pool: Db, filters: IssueFilters): Promise<IssueList> => {
  // Three views of the same table, built from the same filter rules:
  // the filtered list, the unfiltered total, and per-status counts that ignore the status filter.
  const [issues, total, statusCounts] = await Promise.all([
    queryIssues(pool, filters),
    countIssues(pool, { includeArchived: filters.includeArchived }),
    countIssuesByStatus(pool, { ...filters, statuses: undefined }),
  ]);
  return { issues, total, statusCounts };
};
