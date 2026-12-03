export const API_ROUTES = {
  HEALTH: '/api/health',
} as const;

export const APP_TITLE = 'Feature Intelligence';

export const MOCK_AI_LABEL = 'MOCK AI: responses are simulated, no API key in use';

// Health check retries: waits 1s, 2s, then 4s between the four attempts.
export const HEALTH_MAX_ATTEMPTS = 4;
export const HEALTH_RETRY_BASE_DELAY_MS = 1000;
