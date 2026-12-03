import { USER_ID_HEADER } from '@feedback/shared';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { makeFeedback, makeIssue, makeNote, makeUser } from '../test/fakeApi';
import { EMPTY_FILTERS } from '../utils/issueFilters';
import { fetchIssueFeedback, submitFeedback } from './feedback';
import { fetchIssueDetail, fetchIssues, setSupport } from './issues';
import { fetchUsers } from './users';

const stubFetch = (status: number, body: unknown) => {
  const fetchMock = vi.fn().mockResolvedValue(
    new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } }),
  );
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
};

const lastRequest = (fetchMock: ReturnType<typeof vi.fn>) => {
  const [path, init] = fetchMock.mock.calls[0]!;
  return { path: path as string, method: (init.method ?? 'GET') as string, headers: new Headers(init.headers), body: init.body };
};

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('fetchUsers', () => {
  it('gets /api/users and returns the list inside it', async () => {
    const users = [makeUser({ id: 1, name: 'Pat PM', role: 'admin' }), makeUser({ id: 2 })];
    const fetchMock = stubFetch(200, { users });

    expect(await fetchUsers()).toEqual(users);
    expect(lastRequest(fetchMock).path).toBe('/api/users');
  });
});

describe('fetchIssues', () => {
  const list = { issues: [makeIssue({ id: 1 })], total: 1, statusCounts: {}, supportedIssueIds: [] };

  it('asks for /api/issues with no query string when nothing is filtered', async () => {
    const fetchMock = stubFetch(200, list);

    expect(await fetchIssues(EMPTY_FILTERS)).toEqual(list);
    expect(lastRequest(fetchMock).path).toBe('/api/issues');
  });

  it('puts the filters in the query string', async () => {
    const fetchMock = stubFetch(200, list);

    await fetchIssues({ ...EMPTY_FILTERS, statuses: ['NEW'], priorities: ['UNSET'], includeArchived: true });

    expect(lastRequest(fetchMock).path).toBe('/api/issues?status=NEW&priority=UNSET&include_archived=true');
  });

  it('identifies the user, so the server can say which issues they support', async () => {
    const fetchMock = stubFetch(200, list);

    await fetchIssues(EMPTY_FILTERS, { userId: 4 });

    expect(lastRequest(fetchMock).headers.get(USER_ID_HEADER)).toBe('4');
  });
});

describe('fetchIssueDetail', () => {
  it('gets one issue with its notes', async () => {
    const detail = { issue: makeIssue({ id: 5 }), notes: [makeNote({ id: 1 })] };
    const fetchMock = stubFetch(200, detail);

    expect(await fetchIssueDetail(5)).toEqual(detail);
    expect(lastRequest(fetchMock).path).toBe('/api/issues/5');
  });
});

describe('fetchIssueFeedback', () => {
  it('gets the feedback rolled up into an issue and returns the list inside it', async () => {
    const feedback = [makeFeedback({ id: 1, issueId: 5 })];
    const fetchMock = stubFetch(200, { feedback });

    expect(await fetchIssueFeedback(5)).toEqual(feedback);
    expect(lastRequest(fetchMock).path).toBe('/api/feedback/5');
  });
});

describe('submitFeedback', () => {
  it('posts the request as JSON and returns the created feedback and issue', async () => {
    const created = { feedback: makeFeedback({ id: 9, issueId: 3 }), issue: makeIssue({ id: 3 }) };
    const fetchMock = stubFetch(201, created);

    const result = await submitFeedback({ title: 'Dark mode', description: 'Please', submitterName: 'Dana' });

    expect(result).toEqual(created);
    const request = lastRequest(fetchMock);
    expect(request.path).toBe('/api/feedback');
    expect(request.method).toBe('POST');
    expect(JSON.parse(request.body)).toEqual({ title: 'Dark mode', description: 'Please', submitterName: 'Dana' });
  });
});

describe('setSupport', () => {
  it('PUTs to add "Me too" and returns the updated issue', async () => {
    const issue = makeIssue({ id: 5, supportCount: 1, demandScore: 1.5 });
    const fetchMock = stubFetch(200, { issue });

    expect(await setSupport(5, true, { userId: 3 })).toEqual(issue);
    const request = lastRequest(fetchMock);
    expect(request.path).toBe('/api/issues/5/support');
    expect(request.method).toBe('PUT');
    expect(request.headers.get(USER_ID_HEADER)).toBe('3');
  });

  it('DELETEs to remove it', async () => {
    const fetchMock = stubFetch(200, { issue: makeIssue({ id: 5 }) });

    await setSupport(5, false, { userId: 3 });

    expect(lastRequest(fetchMock).method).toBe('DELETE');
  });
});
