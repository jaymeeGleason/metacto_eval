import { USER_ID_HEADER } from '@feedback/shared';
import type { AiMode, IssueStatus } from '@feedback/shared';

// Values shared with the client live in the @feedback/shared package. They are re-exported here so
// server code keeps importing everything from one place, and so there is only one copy of each list.
export {
  AI_MODES,
  AI_SOURCES,
  ANONYMOUS_NAME,
  API_ROUTES,
  DEFAULT_ISSUE_STATUS,
  ERROR_CODES,
  FEEDBACK_DESCRIPTION_MAX,
  FEEDBACK_TITLE_MAX,
  ISSUE_STATUSES,
  NOTE_MAX,
  PRIORITIES,
  PRIORITY_FILTER_VALUES,
  SUBMITTER_NAME_MAX,
  SUPPORT_WEIGHT,
  TICKET_SKIP_REASONS,
  UNSET_PRIORITY,
  USER_ID_HEADER,
  USER_ROLES,
} from '@feedback/shared';
export type {
  AiMode,
  AiSource,
  IssueStatus,
  Priority,
  PriorityFilter,
  TicketSkipReason,
  UserRole,
} from '@feedback/shared';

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

export const DEFAULT_PORT = 3001;

// Matches docker-compose.yml (container "rocky", host port 5433), so a fresh checkout works with no .env file.
export const DEFAULT_DATABASE_URL = 'postgres://feedback:feedback@localhost:5433/feedback';
// Fail fast when Postgres is down instead of letting a request hang.
export const DB_CONNECTION_TIMEOUT_MS = 2000;

export const MS_PER_DAY = 24 * 60 * 60 * 1000;
export const MS_PER_MINUTE = 60 * 1000;

export const DEFAULT_AI_MODE: AiMode = 'mock';

// Client-facing messages for the fake-login checks.
export const AUTH_MESSAGES = {
  UNKNOWN_USER: `Unknown user in ${USER_ID_HEADER} header`,
  NOT_LOGGED_IN: 'Unauthorized',
  NOT_ADMIN: 'Unauthorized',
} as const;

export const TICKETS_PER_REQUEST_MAX = 100;

// Creating the epic ticket moves an issue to IN_BACKLOG, but only from these statuses,
// so an issue that is already PLANNED or later is never moved backwards.
export const AUTO_BACKLOG_FROM_STATUSES: readonly IssueStatus[] = ['NEW', 'UNDER_REVIEW'];

// The mock ticket provider's fake Jira. The ".invalid" TLD can never resolve, so links cannot leak anywhere real.
export const MOCK_TICKET_URL_BASE = 'https://mock-jira.invalid/browse';
export const MOCK_TICKET_KEY_PREFIX = 'MOCK';

export const REFRESH_JOB_NAME = 'refresh';
