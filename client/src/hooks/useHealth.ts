import { useEffect, useState } from 'react';
import { fetchHealth } from '../api/health';
import type { HealthResponse } from '../api/health';

interface HealthState {
  health: HealthResponse | null;
  isLoading: boolean;
  error: string | null;
}

export function useHealth(): HealthState {
  const [state, setState] = useState<HealthState>({ health: null, isLoading: true, error: null });

  useEffect(() => {
    let cancelled = false;
    fetchHealth()
      .then((health) => {
        if (!cancelled) setState({ health, isLoading: false, error: null });
      })
      .catch((err: unknown) => {
        const message = err instanceof Error ? err.message : 'Unknown error';
        if (!cancelled) setState({ health: null, isLoading: false, error: message });
      });
    return () => {
      cancelled = true;
    };
  }, []);

  return state;
}
