import { useQuery } from '@tanstack/react-query';
import { fetchIssueDetail } from '../api/issues';
import { fetchIssueFeedback } from '../api/feedback';

// The feedback rolled into an issue and the PM notes, loaded only while a row is open.
export const useIssueDetails = (issueId: number) => {
  const feedback = useQuery({
    queryKey: ['issue-feedback', issueId],
    queryFn: ({ signal }) => fetchIssueFeedback(issueId, { signal }),
  });
  const detail = useQuery({
    queryKey: ['issue-detail', issueId],
    queryFn: ({ signal }) => fetchIssueDetail(issueId, { signal }),
  });
  return {
    feedback: feedback.data,
    notes: detail.data?.notes,
    isLoading: feedback.isPending || detail.isPending,
    error: feedback.error ?? detail.error,
  };
};
