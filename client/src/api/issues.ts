import { API_ROUTES } from '@feedback/shared';
import type { Issue, IssueDetail, IssueList, IssueResponse } from '@feedback/shared';
import { filtersToQuery } from '../utils/issueFilters';
import type { IssueFilters } from '../utils/issueFilters';
import { apiRequest } from './http';

export interface CallOptions {
  userId?: number | null;
  signal?: AbortSignal;
}

export const fetchIssues = (filters: IssueFilters, options: CallOptions = {}): Promise<IssueList> => {
  const query = filtersToQuery(filters);
  return apiRequest<IssueList>(query ? `${API_ROUTES.ISSUES}?${query}` : API_ROUTES.ISSUES, options);
};

export const fetchIssueDetail = (issueId: number, options: CallOptions = {}): Promise<IssueDetail> =>
  apiRequest<IssueDetail>(`${API_ROUTES.ISSUES}/${issueId}`, options);

// "Me too" on (PUT) or off (DELETE). Returns the issue with its new counts.
export const setSupport = async (issueId: number, supported: boolean, options: CallOptions = {}): Promise<Issue> =>
  (
    await apiRequest<IssueResponse>(`${API_ROUTES.ISSUES}/${issueId}/support`, {
      ...options,
      method: supported ? 'PUT' : 'DELETE',
    })
  ).issue;
