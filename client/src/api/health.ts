import { API_ROUTES } from '../constants';

// Mirrors the server's /api/health response. Shared types come in a later chunk.
export interface HealthResponse {
  status: 'ok';
  aiMode: 'mock' | 'anthropic';
  database: 'ok';
}

// The signal lets the caller cancel the request itself, not just ignore its result.
export const fetchHealth = async (signal?: AbortSignal): Promise<HealthResponse> => {
  const res = await fetch(API_ROUTES.HEALTH, { signal });
  if (!res.ok) {
    throw new Error(`Health check failed with status ${res.status}`);
  }
  return (await res.json()) as HealthResponse;
};
