import type { AiMode, AiSource, IssueStatus, Priority, TicketSkipReason, UserRole } from './constants.js';

// The shapes that cross the network, exactly as the client receives them as JSON. That is why every
// timestamp is a string (an ISO 8601 date-time), never a Date. The server has a compile-time check
// (server/src/sharedContract.test.ts) that its own types serialize to these.
export type IsoTimestamp = string;

export interface User {
  id: number;
  name: string;
  role: UserRole;
}

export interface Issue {
  id: number;
  title: string;
  description: string;
  customerNeed: string | null;
  feedbackCount: number;
  supportCount: number;
  demandScore: number;
  priority: Priority | null;
  status: IssueStatus;
  theme: string | null;
  scores: unknown;
  aiSource: AiSource | null;
  jiraKey: string | null;
  jiraUrl: string | null;
  // A calendar date, YYYY-MM-DD.
  targetDate: string | null;
  createdAt: IsoTimestamp;
  updatedAt: IsoTimestamp;
  archivedAt: IsoTimestamp | null;
}

export interface Feedback {
  id: number;
  userId: number | null;
  submitterName: string;
  issueId: number | null;
  title: string;
  description: string;
  needStatement: string | null;
  createdAt: IsoTimestamp;
  updatedAt: IsoTimestamp;
  archivedAt: IsoTimestamp | null;
}

export interface Note {
  id: number;
  userId: number;
  authorName: string;
  note: string;
  createdAt: IsoTimestamp;
}

export interface JobRun {
  ranAt: IsoTimestamp;
  durationMs: number;
  issuesChecked: number;
  issuesChanged: number;
}

export interface SkippedTicket {
  issueId: number;
  reason: TicketSkipReason;
}

// Responses

export interface HealthResponse {
  status: 'ok' | 'degraded';
  aiMode: AiMode;
  database: 'ok' | 'unreachable';
}

export interface ApiErrorBody {
  error: {
    code: string;
    message: string;
    // Present on validation errors: one entry per bad field.
    details?: { path: string; message: string }[];
  };
}

export interface IssueList {
  issues: Issue[];
  // All issues ignoring every filter except the archived toggle, for "12 of 31".
  total: number;
  // Matches per status, ignoring the status filter itself so the filter options keep their counts.
  statusCounts: Record<IssueStatus, number>;
  // Ids of the issues the requesting user has said "Me too" on. Empty for an anonymous visitor.
  supportedIssueIds: number[];
}

export interface IssueDetail {
  issue: Issue;
  notes: Note[];
}

export interface UsersResponse {
  users: User[];
}

export interface FeedbackListResponse {
  feedback: Feedback[];
}

// Returned by the single-issue writes, such as "Me too".
export interface IssueResponse {
  issue: Issue;
}

export interface SubmitFeedbackResponse {
  feedback: Feedback;
  issue: Issue;
}

export interface TicketBatchResult {
  created: Issue[];
  skipped: SkippedTicket[];
}

// Requests

export interface SubmitFeedbackRequest {
  title: string;
  description: string;
  // Leave out (or send "Anonymous") to submit anonymously.
  submitterName?: string;
}

export interface PatchIssueRequest {
  priority?: Priority | null;
  status?: IssueStatus;
  // Archiving is one-way for now, so only `true` is accepted.
  archived?: true;
}

export interface AddNoteRequest {
  note: string;
}

export interface CreateTicketsRequest {
  issueIds: number[];
  // YYYY-MM-DD
  targetDate: string;
}
