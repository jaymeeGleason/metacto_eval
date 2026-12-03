import type {
  AiSource,
  IssueStatus,
  Priority,
  PriorityFilter,
  TicketSkipReason,
  UserRole,
} from './constants.js';

export interface AuthUser {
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
  // Calendar date as YYYY-MM-DD.
  targetDate: string | null;
  createdAt: Date;
  updatedAt: Date;
  archivedAt: Date | null;
}

export interface Feedback {
  id: number;
  userId: number | null;
  submitterName: string;
  issueId: number | null;
  title: string;
  description: string;
  needStatement: string | null;
  createdAt: Date;
  updatedAt: Date;
  archivedAt: Date | null;
}

export interface Note {
  id: number;
  userId: number;
  authorName: string;
  note: string;
  createdAt: Date;
}

// What a PM (or ticket creation) may change on an issue. Fields left out are not touched.
export interface IssueChanges {
  priority?: Priority | null;
  status?: IssueStatus;
  // Archiving is one-way for now, so this can only be true.
  archived?: true;
  ticket?: { key: string; url: string; targetDate: string };
}

export interface JobRun {
  ranAt: Date;
  durationMs: number;
  issuesChecked: number;
  issuesChanged: number;
}

export interface SkippedTicket {
  issueId: number;
  reason: TicketSkipReason;
}

export interface TicketBatchResult {
  created: Issue[];
  skipped: SkippedTicket[];
}

export interface IssueFilters {
  statuses?: IssueStatus[];
  priorities?: PriorityFilter[];
  // Inclusive calendar dates (YYYY-MM-DD, UTC) matched against updated_at.
  updatedFrom?: string;
  updatedTo?: string;
  includeArchived: boolean;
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
