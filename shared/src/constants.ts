// Values both the server and the client need. The server validates against these and the SQL CHECK
// constraints mirror them (a database test fails if they drift); the client builds its dropdowns,
// filters and form limits from the same lists.

export const API_ROUTES = {
  HEALTH: '/api/health',
  USERS: '/api/users',
  FEEDBACK: '/api/feedback',
  ISSUES: '/api/issues',
  JOBS: '/api/jobs',
} as const;

// Fake login: the client sends the chosen user's id in this header. Not real security.
export const USER_ID_HEADER = 'x-user-id';

export const ERROR_CODES = {
  VALIDATION: 'VALIDATION_ERROR',
  UNAUTHORIZED: 'UNAUTHORIZED',
  FORBIDDEN: 'FORBIDDEN',
  NOT_FOUND: 'NOT_FOUND',
  CONFLICT: 'CONFLICT',
  INTERNAL: 'INTERNAL_ERROR',
} as const;

export const USER_ROLES = ['user', 'admin'] as const;
export type UserRole = (typeof USER_ROLES)[number];

export const PRIORITIES = ['LOW', 'MED', 'HIGH'] as const;
export type Priority = (typeof PRIORITIES)[number];

// Pseudo-priority for the issues filter: matches issues a PM has not prioritized yet.
export const UNSET_PRIORITY = 'UNSET';
export const PRIORITY_FILTER_VALUES = [...PRIORITIES, UNSET_PRIORITY] as const;
export type PriorityFilter = (typeof PRIORITY_FILTER_VALUES)[number];

export const ISSUE_STATUSES = [
  'NEW',
  'UNDER_REVIEW',
  'IN_BACKLOG',
  'PLANNED',
  'IN_PROGRESS',
  'SHIPPED',
  'DECLINED',
] as const;
export type IssueStatus = (typeof ISSUE_STATUSES)[number];
export const DEFAULT_ISSUE_STATUS: IssueStatus = 'NEW';

export const AI_MODES = ['mock', 'anthropic'] as const;
export type AiMode = (typeof AI_MODES)[number];

export const AI_SOURCES = ['mock', 'anthropic'] as const;
export type AiSource = (typeof AI_SOURCES)[number];

export const ANONYMOUS_NAME = 'Anonymous';

// A "Me too" counts for half of a full report in demand_score.
export const SUPPORT_WEIGHT = 0.5;

export const FEEDBACK_TITLE_MAX = 200;
export const FEEDBACK_DESCRIPTION_MAX = 5000;
export const SUBMITTER_NAME_MAX = 100;
export const NOTE_MAX = 2000;

// Why an issue was left out of a bulk ticket request.
export const TICKET_SKIP_REASONS = { ARCHIVED: 'archived', ALREADY_HAS_TICKET: 'already_has_ticket' } as const;
export type TicketSkipReason = (typeof TICKET_SKIP_REASONS)[keyof typeof TICKET_SKIP_REASONS];
