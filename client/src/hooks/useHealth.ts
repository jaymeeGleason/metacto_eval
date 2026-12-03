import { useCallback, useEffect, useState } from 'react';
import type { HealthResponse } from '@feedback/shared';
import { fetchHealth } from '../api/health';
import { HEALTH_MAX_ATTEMPTS, HEALTH_RETRY_BASE_DELAY_MS } from '../constants';
import { retryWithBackoff } from '../utils/retry';

interface HealthState {
  health: HealthResponse | null;
  isLoading: boolean;
  error: string | null;
  // 1-based number of the attempt in progress (or the last one made).
  attempt: number;
}

interface UseHealthResult extends HealthState {
  retry: () => void;
}

const INITIAL_STATE: HealthState = { health: null, isLoading: true, error: null, attempt: 1 };

export const useHealth = (): UseHealthResult => {
  const [state, setState] = useState<HealthState>(INITIAL_STATE);
  // Bumping this re-runs the effect, which is how the manual Retry button works.
  const [runId, setRunId] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;

    retryWithBackoff(fetchHealth, {
      attempts: HEALTH_MAX_ATTEMPTS,
      baseDelayMs: HEALTH_RETRY_BASE_DELAY_MS,
      signal,
      onRetry: (nextAttempt) => setState((prev) => ({ ...prev, attempt: nextAttempt })),
    })
      .then((health) => {
        if (!signal.aborted) setState((prev) => ({ ...prev, health, isLoading: false, error: null }));
      })
      .catch((err: unknown) => {
        // An abort is the cleanup path (unmount or manual retry), not a failure to report.
        if (signal.aborted) return;
        const message = err instanceof Error ? err.message : 'Unknown error';
        setState((prev) => ({ ...prev, health: null, isLoading: false, error: message }));
      });

    // Aborting cancels the in-flight fetch and any pending backoff wait.
    return () => controller.abort();
  }, [runId]);

  const retry = useCallback(() => {
    setState(INITIAL_STATE);
    setRunId((id) => id + 1);
  }, []);

  return { ...state, retry };
};
