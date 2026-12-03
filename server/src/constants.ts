export const HTTP_STATUS = {
  OK: 200,
  BAD_REQUEST: 400,
  NOT_FOUND: 404,
  SERVICE_UNAVAILABLE: 503,
  INTERNAL_SERVER_ERROR: 500,
} as const;

export const API_ROUTES = {
  HEALTH: '/api/health',
} as const;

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
  NOT_FOUND: 'NOT_FOUND',
  INTERNAL: 'INTERNAL_ERROR',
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
