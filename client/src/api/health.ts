import { API_ROUTES } from '../constants';

// Mirrors the server's /api/health response. Shared types come in a later chunk.
export interface HealthResponse {
  status: 'ok';
  aiMode: 'mock' | 'anthropic';
}

export async function fetchHealth(): Promise<HealthResponse> {
  const res = await fetch(API_ROUTES.HEALTH);
  if (!res.ok) {
    throw new Error(`Health check failed with status ${res.status}`);
  }
  return (await res.json()) as HealthResponse;
}
