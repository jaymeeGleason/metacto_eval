import { useMutation, useQueryClient } from '@tanstack/react-query';
import { setSupport } from '../api/issues';
import { useCurrentUser } from '../context/CurrentUserContext';
import { ISSUES_QUERY_KEY } from './useIssues';

interface ToggleSupportInput {
  issueId: number;
  supported: boolean;
}

// After the server answers, reload the list rather than patching it by hand: the server owns the demand
// score and the set of supported issues, so there is only one source of truth.
export const useToggleSupport = () => {
  const { userId } = useCurrentUser();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ issueId, supported }: ToggleSupportInput) => setSupport(issueId, supported, { userId }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: [ISSUES_QUERY_KEY] }),
  });
};
