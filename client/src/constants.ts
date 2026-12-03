import type { IssueStatus, PriorityFilter } from '@feedback/shared';

export const APP_TITLE = 'Feature Intelligence';

export const MOCK_AI_LABEL = 'MOCK AI: responses are simulated, no API key in use';

// Health check retries: waits 1s, 2s, then 4s between the four attempts.
export const HEALTH_MAX_ATTEMPTS = 4;
export const HEALTH_RETRY_BASE_DELAY_MS = 1000;

// Where the fake login remembers who you are between reloads.
export const CURRENT_USER_STORAGE_KEY = 'feedback.currentUserId';

// Display text for the enum values the server sends.
export const STATUS_LABELS: Record<IssueStatus, string> = {
  NEW: 'New',
  UNDER_REVIEW: 'Under review',
  IN_BACKLOG: 'In backlog',
  PLANNED: 'Planned',
  IN_PROGRESS: 'In progress',
  SHIPPED: 'Shipped',
  DECLINED: 'Declined',
};

export const PRIORITY_LABELS: Record<PriorityFilter, string> = {
  LOW: 'Low',
  MED: 'Medium',
  HIGH: 'High',
  UNSET: 'Unset',
};

// The quick "last updated" ranges in the filter bar.
export const DATE_PRESET_DAYS = [7, 30, 90] as const;
