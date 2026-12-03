import { useMemo } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { FilterBar } from '../components/FilterBar';
import { IssuesTable } from '../components/IssuesTable';
import { useCurrentUser } from '../context/CurrentUserContext';
import { useIssues } from '../hooks/useIssues';
import { useToggleSupport } from '../hooks/useToggleSupport';
import { filtersToQuery, parseFilters } from '../utils/issueFilters';
import type { IssueFilters } from '../utils/issueFilters';

export const IssuesPage = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const { userId } = useCurrentUser();
  // The address bar is the source of truth for filters, so a filtered view can be shared or reloaded.
  const filters = useMemo(() => parseFilters(location.search), [location.search]);
  const { data, error, refetch } = useIssues(filters);
  const toggleSupport = useToggleSupport();

  const changeFilters = (next: IssueFilters) => {
    const query = filtersToQuery(next);
    // Replace, not push: ticking five boxes should not take five Back clicks to undo.
    navigate({ pathname: location.pathname, search: query ? `?${query}` : '' }, { replace: true });
  };

  return (
    <section>
      <h2>Issues</h2>
      <FilterBar filters={filters} statusCounts={data?.statusCounts} onChange={changeFilters} />

      {toggleSupport.error && <p role="alert">Could not update "Me too": {toggleSupport.error.message}</p>}

      {!data && !error && <p>Loading issues...</p>}
      {!data && error && (
        <div role="alert">
          <p>Could not load issues: {error.message}</p>
          <button type="button" onClick={() => refetch()}>
            Retry
          </button>
        </div>
      )}
      {data && (
        <>
          <p>
            {data.issues.length} of {data.total} issues
          </p>
          {data.issues.length === 0 ? (
            <p>No issues match these filters.</p>
          ) : (
            <IssuesTable
              issues={data.issues}
              supportedIssueIds={data.supportedIssueIds}
              canSupport={userId !== null}
              pendingSupportIssueId={toggleSupport.isPending ? toggleSupport.variables.issueId : null}
              onToggleSupport={(issueId, supported) => toggleSupport.mutate({ issueId, supported })}
            />
          )}
        </>
      )}
    </section>
  );
};
