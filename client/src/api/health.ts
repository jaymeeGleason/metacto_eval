import { API_ROUTES } from '@feedback/shared';
import type { HealthResponse } from '@feedback/shared';

// The signal lets the caller cancel the request itself, not just ignore its result.
export const fetchHealth = async (signal?: AbortSignal): Promise<HealthResponse> => {
  const res = await fetch(API_ROUTES.HEALTH, { signal });
  if (!res.ok) {
    throw new Error(`Health check failed with status ${res.status}`);
  }
  return (await res.json()) as HealthResponse;
};
