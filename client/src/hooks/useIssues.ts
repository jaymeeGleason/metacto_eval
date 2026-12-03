import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { fetchIssues } from '../api/issues';
import { useCurrentUser } from '../context/CurrentUserContext';
import { filtersToQuery } from '../utils/issueFilters';
import type { IssueFilters } from '../utils/issueFilters';

export const ISSUES_QUERY_KEY = 'issues';

// The list depends on the filters and on who is asking (the server marks which issues they "Me too"'d).
export const useIssues = (filters: IssueFilters) => {
  const { userId } = useCurrentUser();
  return useQuery({
    queryKey: [ISSUES_QUERY_KEY, filtersToQuery(filters), userId],
    queryFn: ({ signal }) => fetchIssues(filters, { userId, signal }),
    // Keep showing the old rows while a changed filter loads, instead of flashing "Loading".
    placeholderData: keepPreviousData,
  });
};
