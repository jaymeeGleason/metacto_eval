import type { Feedback, Issue, IssueStatus, Note, User } from '@feedback/shared';
import { ISSUE_STATUSES, SUPPORT_WEIGHT, UNSET_PRIORITY, USER_ID_HEADER } from '@feedback/shared';
import { vi } from 'vitest';

// A stand-in for the server, so screen tests need no network and no database. It follows the real
// API's rules where the screens depend on them (filtering, "Me too" scoring, 401 without a user) and
// records every request so tests can assert exactly what the client sent.

const NOW = '2026-12-01T12:00:00.000Z';

export const makeUser = (overrides: Partial<User> & { id: number }): User => ({
  name: `User ${overrides.id}`,
  role: 'user',
  ...overrides,
});

export const makeIssue = (overrides: Partial<Issue> & { id: number }): Issue => ({
  title: `Issue ${overrides.id}`,
  description: `Summary of issue ${overrides.id}`,
  customerNeed: null,
  feedbackCount: 1,
  supportCount: 0,
  demandScore: 1,
  priority: null,
  status: 'NEW',
  theme: null,
  scores: null,
  aiSource: null,
  jiraKey: null,
  jiraUrl: null,
  targetDate: null,
  createdAt: NOW,
  updatedAt: NOW,
  archivedAt: null,
  ...overrides,
});

export const makeFeedback = (overrides: Partial<Feedback> & { id: number; issueId: number }): Feedback => ({
  userId: null,
  submitterName: 'Anonymous',
  title: `Request ${overrides.id}`,
  description: `Details of request ${overrides.id}`,
  needStatement: null,
  createdAt: NOW,
  updatedAt: NOW,
  archivedAt: null,
  ...overrides,
});

export const makeNote = (overrides: Partial<Note> & { id: number }): Note => ({
  userId: 1,
  authorName: 'Pat PM',
  note: `Note ${overrides.id}`,
  createdAt: NOW,
  ...overrides,
});

export interface RecordedCall {
  method: string;
  path: string;
  // The query string without the leading "?".
  search: string;
  // The X-User-Id header, or null when the request was anonymous.
  userId: string | null;
  body: unknown;
}

export interface FakeApiData {
  users: User[];
  issues: Issue[];
  feedback: Record<number, Feedback[]>;
  notes: Record<number, Note[]>;
  // Which issues each user (by id) has said "Me too" on.
  supported: Record<number, number[]>;
  aiMode: 'mock' | 'anthropic';
}

interface FailureDetail {
  path: string;
  message: string;
}

interface Failure {
  method: string;
  path: string;
  status: number;
  message: string;
  // What the real server adds to validation errors (400): one entry per bad field.
  details?: FailureDetail[];
  // Fails this many times, then behaves normally again. Infinity means always.
  remaining: number;
}

export interface FakeApi {
  fetch: ReturnType<typeof vi.fn>;
  data: FakeApiData;
  calls: RecordedCall[];
  callsTo: (method: string, path: string) => RecordedCall[];
  // Makes matching requests fail with an API error body, like the real server's.
  fail: (
    method: string,
    path: string,
    status: number,
    message: string,
    times?: number,
    details?: FailureDetail[],
  ) => void;
}

const json = (status: number, body: unknown): Response =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

const errorBody = (status: number, message: string, details?: FailureDetail[]) =>
  json(status, { error: { code: status === 401 ? 'UNAUTHORIZED' : 'ERROR', message, ...(details && { details }) } });

const parseList = (value: string | null): string[] => (value ? value.split(',') : []);

export const createFakeApi = (initial: Partial<FakeApiData> = {}): FakeApi => {
  const data: FakeApiData = {
    users: [],
    issues: [],
    feedback: {},
    notes: {},
    supported: {},
    aiMode: 'mock',
    ...initial,
  };
  const calls: RecordedCall[] = [];
  const failures: Failure[] = [];

  const listIssues = (params: URLSearchParams, userId: number | null) => {
    const statuses = parseList(params.get('status'));
    const priorities = parseList(params.get('priority'));
    const includeArchived = params.get('include_archived') === 'true';
    // Date filters are not simulated: tests only check that the client sends them.
    const visible = data.issues.filter((issue) => includeArchived || issue.archivedAt === null);
    const matchesPriority = (issue: Issue) =>
      priorities.length === 0 || priorities.includes(issue.priority ?? UNSET_PRIORITY);
    const matchesStatus = (issue: Issue) => statuses.length === 0 || statuses.includes(issue.status);

    const statusCounts = Object.fromEntries(ISSUE_STATUSES.map((status) => [status, 0])) as Record<
      IssueStatus,
      number
    >;
    // Like the server: counts ignore the status filter itself, so the options keep their numbers.
    visible.filter(matchesPriority).forEach((issue) => (statusCounts[issue.status] += 1));

    return {
      issues: visible.filter(matchesPriority).filter(matchesStatus),
      total: visible.length,
      statusCounts,
      supportedIssueIds: userId === null ? [] : (data.supported[userId] ?? []),
    };
  };

  const setSupport = (issueId: number, userId: number, on: boolean): Issue | undefined => {
    const issue = data.issues.find((candidate) => candidate.id === issueId);
    if (!issue) return undefined;
    const current = new Set(data.supported[userId] ?? []);
    const had = current.has(issueId);
    if (on && !had) current.add(issueId);
    if (!on && had) current.delete(issueId);
    data.supported[userId] = [...current];
    if (on !== had) {
      issue.supportCount += on ? 1 : -1;
      issue.demandScore += on ? SUPPORT_WEIGHT : -SUPPORT_WEIGHT;
    }
    return { ...issue };
  };

  const route = (method: string, path: string, params: URLSearchParams, userId: number | null, body: unknown) => {
    if (method === 'GET' && path === '/api/health') {
      return json(200, { status: 'ok', aiMode: data.aiMode, database: 'ok' });
    }
    if (method === 'GET' && path === '/api/users') return json(200, { users: data.users });
    if (method === 'GET' && path === '/api/issues') return json(200, listIssues(params, userId));

    const issueMatch = /^\/api\/issues\/(\d+)(\/support)?$/.exec(path);
    if (issueMatch) {
      const issueId = Number(issueMatch[1]);
      if (issueMatch[2] && (method === 'PUT' || method === 'DELETE')) {
        if (userId === null) return errorBody(401, 'Unauthorized');
        const issue = setSupport(issueId, userId, method === 'PUT');
        return issue ? json(200, { issue }) : errorBody(404, `Issue ${issueId} not found`);
      }
      if (method === 'GET') {
        const issue = data.issues.find((candidate) => candidate.id === issueId);
        return issue
          ? json(200, { issue, notes: data.notes[issueId] ?? [] })
          : errorBody(404, `Issue ${issueId} not found`);
      }
    }

    const feedbackMatch = /^\/api\/feedback\/(\d+)$/.exec(path);
    if (method === 'GET' && feedbackMatch) {
      return json(200, { feedback: data.feedback[Number(feedbackMatch[1])] ?? [] });
    }

    if (method === 'POST' && path === '/api/feedback') {
      const input = body as { title: string; description: string; submitterName?: string };
      const issue = makeIssue({ id: 1000 + data.issues.length, title: input.title });
      const feedback = makeFeedback({
        id: 2000 + data.issues.length,
        issueId: issue.id,
        title: input.title,
        description: input.description,
        submitterName: input.submitterName ?? 'Anonymous',
      });
      return json(201, { feedback, issue });
    }

    return errorBody(404, `Fake API has no route for ${method} ${path}`);
  };

  const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const url = new URL(String(input), 'http://localhost');
    const method = (init?.method ?? 'GET').toUpperCase();
    const userHeader = new Headers(init?.headers).get(USER_ID_HEADER);
    const body = typeof init?.body === 'string' ? JSON.parse(init.body) : undefined;
    calls.push({ method, path: url.pathname, search: url.search.replace(/^\?/, ''), userId: userHeader, body });

    const failure = failures.find(
      (candidate) => candidate.method === method && candidate.path === url.pathname && candidate.remaining > 0,
    );
    if (failure) {
      failure.remaining -= 1;
      return errorBody(failure.status, failure.message, failure.details);
    }
    return route(method, url.pathname, url.searchParams, userHeader === null ? null : Number(userHeader), body);
  });

  return {
    fetch: fetchMock,
    data,
    calls,
    callsTo: (method, path) => calls.filter((call) => call.method === method && call.path === path),
    fail: (method, path, status, message, times = Infinity, details) => {
      failures.push({ method, path, status, message, details, remaining: times });
    },
  };
};
