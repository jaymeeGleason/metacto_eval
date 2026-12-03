export const HTTP_STATUS = {
  OK: 200,
  CREATED: 201,
  BAD_REQUEST: 400,
  UNAUTHORIZED: 401,
  FORBIDDEN: 403,
  NOT_FOUND: 404,
  CONFLICT: 409,
  INTERNAL_SERVER_ERROR: 500,
  SERVICE_UNAVAILABLE: 503,
} as const;

export const API_ROUTES = {
  HEALTH: '/api/health',
  USERS: '/api/users',
  FEEDBACK: '/api/feedback',
  ISSUES: '/api/issues',
  JOBS: '/api/jobs',
} as const;

// Fake login: the client sends the chosen user's id in this header. Not real security.
export const USER_ID_HEADER = 'x-user-id';

export const DEFAULT_PORT = 3001;

// Matches docker-compose.yml (container "rocky", host port 5433), so a fresh checkout works with no .env file.
export const DEFAULT_DATABASE_URL = 'postgres://feedback:feedback@localhost:5433/feedback';
// Fail fast when Postgres is down instead of letting a request hang.
export const DB_CONNECTION_TIMEOUT_MS = 2000;

export const MS_PER_DAY = 24 * 60 * 60 * 1000;
export const MS_PER_MINUTE = 60 * 1000;

export const AI_MODES = ['mock', 'anthropic'] as const;
export type AiMode = (typeof AI_MODES)[number];
export const DEFAULT_AI_MODE: AiMode = 'mock';

export const ERROR_CODES = {
  VALIDATION: 'VALIDATION_ERROR',
  UNAUTHORIZED: 'UNAUTHORIZED',
  FORBIDDEN: 'FORBIDDEN',
  NOT_FOUND: 'NOT_FOUND',
  CONFLICT: 'CONFLICT',
  INTERNAL: 'INTERNAL_ERROR',
} as const;

// Client-facing messages for the fake-login checks.
export const AUTH_MESSAGES = {
  UNKNOWN_USER: `Unknown user in ${USER_ID_HEADER} header`,
  NOT_LOGGED_IN: 'Unauthorized',
  NOT_ADMIN: 'Unauthorized',
} as const;

// Enum-like value sets. These are mirrored by CHECK constraints in the SQL migrations;
// a database test fails if the two drift apart.
export const USER_ROLES = ['user', 'admin'] as const;
export type UserRole = (typeof USER_ROLES)[number];

export const PRIORITIES = ['LOW', 'MED', 'HIGH'] as const;
export type Priority = (typeof PRIORITIES)[number];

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

export const AI_SOURCES = ['mock', 'anthropic'] as const;
export type AiSource = (typeof AI_SOURCES)[number];

export const ANONYMOUS_NAME = 'Anonymous';

// Pseudo-priority for the issues filter: matches issues a PM has not prioritized yet.
export const UNSET_PRIORITY = 'UNSET';
export const PRIORITY_FILTER_VALUES = [...PRIORITIES, UNSET_PRIORITY] as const;
export type PriorityFilter = (typeof PRIORITY_FILTER_VALUES)[number];

// A "Me too" counts for half of a full report in demand_score.
export const SUPPORT_WEIGHT = 0.5;

export const FEEDBACK_TITLE_MAX = 200;
export const FEEDBACK_DESCRIPTION_MAX = 5000;
export const SUBMITTER_NAME_MAX = 100;
export const NOTE_MAX = 2000;
export const TICKETS_PER_REQUEST_MAX = 100;

// Creating the epic ticket moves an issue to IN_BACKLOG, but only from these statuses,
// so an issue that is already PLANNED or later is never moved backwards.
export const AUTO_BACKLOG_FROM_STATUSES: readonly IssueStatus[] = ['NEW', 'UNDER_REVIEW'];

// Why an issue was left out of a bulk ticket request.
export const TICKET_SKIP_REASONS = { ARCHIVED: 'archived', ALREADY_HAS_TICKET: 'already_has_ticket' } as const;
export type TicketSkipReason = (typeof TICKET_SKIP_REASONS)[keyof typeof TICKET_SKIP_REASONS];

// The mock ticket provider's fake Jira. The ".invalid" TLD can never resolve, so links cannot leak anywhere real.
export const MOCK_TICKET_URL_BASE = 'https://mock-jira.invalid/browse';
export const MOCK_TICKET_KEY_PREFIX = 'MOCK';

export const REFRESH_JOB_NAME = 'refresh';
