import { beforeEach, describe, expect, it } from 'vitest';
import {
  API_ROUTES,
  HTTP_STATUS,
  ISSUE_STATUSES,
  MOCK_TICKET_URL_BASE,
  TICKETS_PER_REQUEST_MAX,
} from '../constants.js';
import type { IssueStatus } from '../constants.js';
import { useTestApi } from '../test/api.js';
import { insertIssue, insertPmAndUser, LONG_AGO, readUpdatedAt } from '../test/fixtures.js';

const TARGET_DATE = '2026-06-30';

describe('POST /api/issues/tickets (PM only, mock Jira)', () => {
  const api = useTestApi();
  let pmId: number;
  let userId: number;

  beforeEach(async () => {
    ({ pmId, userId } = await insertPmAndUser(api.pool));
  });

  // `as` is the caller: a user id, or null for "not logged in". (Not undefined: that would trigger the default.)
  const createTickets = (body: unknown, as: number | null = pmId) =>
    api.request(`${API_ROUTES.ISSUES}/tickets`, { method: 'POST', body, userId: as ?? undefined });

  const issueWithStatus = (status: IssueStatus) => insertIssue(api.pool, { status, updatedAt: LONG_AGO });

  const getIssue = async (id: number) => (await api.request(`${API_ROUTES.ISSUES}/${id}`)).body.issue;

  describe('who may call it', () => {
    it('returns 401 with no user, 403 for a regular user, 200 for a PM', async () => {
      const id = await issueWithStatus('NEW');
      const body = { issueIds: [id], targetDate: TARGET_DATE };

      expect((await createTickets(body, null)).status).toBe(HTTP_STATUS.UNAUTHORIZED);
      expect((await createTickets(body, userId)).status).toBe(HTTP_STATUS.FORBIDDEN);
      expect((await createTickets(body, pmId)).status).toBe(HTTP_STATUS.OK);
    });

    it('creates nothing when the caller is rejected', async () => {
      const id = await issueWithStatus('NEW');

      await createTickets({ issueIds: [id], targetDate: TARGET_DATE }, userId);

      expect((await getIssue(id)).jiraKey).toBeNull();
    });
  });

  describe('creating tickets', () => {
    it('gives each issue a mock key, a clearly fake url, and the target date', async () => {
      const a = await issueWithStatus('NEW');
      const b = await issueWithStatus('NEW');

      const { body } = await createTickets({ issueIds: [a, b], targetDate: TARGET_DATE });

      expect(body.skipped).toEqual([]);
      expect(body.created).toHaveLength(2);
      expect(await getIssue(a)).toMatchObject({
        jiraKey: `MOCK-${a}`,
        jiraUrl: `${MOCK_TICKET_URL_BASE}/MOCK-${a}`,
        targetDate: TARGET_DATE,
      });
      expect((await getIssue(b)).jiraKey).toBe(`MOCK-${b}`);
    });

    it.each(['NEW', 'UNDER_REVIEW'] as const)('moves a %s issue to IN_BACKLOG', async (status) => {
      const id = await issueWithStatus(status);

      const { body } = await createTickets({ issueIds: [id], targetDate: TARGET_DATE });

      expect(body.created[0]).toMatchObject({ id, status: 'IN_BACKLOG' });
    });

    it.each(ISSUE_STATUSES.filter((s) => s !== 'NEW' && s !== 'UNDER_REVIEW'))(
      'keeps a %s issue at that status (never moves backwards) but still adds the ticket',
      async (status) => {
        const id = await issueWithStatus(status);

        const { body } = await createTickets({ issueIds: [id], targetDate: TARGET_DATE });

        expect(body.created[0]).toMatchObject({ id, status, jiraKey: `MOCK-${id}` });
      },
    );

    it('bumps updated_at on the issues it changed', async () => {
      const id = await issueWithStatus('NEW');

      await createTickets({ issueIds: [id], targetDate: TARGET_DATE });

      expect(await readUpdatedAt(api.pool, id)).not.toBe(LONG_AGO);
    });

    it('handles an id listed twice once', async () => {
      const id = await issueWithStatus('NEW');

      const { body } = await createTickets({ issueIds: [id, id], targetDate: TARGET_DATE });

      expect(body.created).toHaveLength(1);
      expect(body.skipped).toEqual([]);
    });
  });

  describe('issues that are skipped, not failed', () => {
    it('skips an archived issue and one that already has a ticket, and says why', async () => {
      const fresh = await issueWithStatus('NEW');
      const archived = await insertIssue(api.pool, { archived: true, updatedAt: LONG_AGO });
      const ticketed = await insertIssue(api.pool, { jiraKey: 'EXISTING-1', status: 'NEW', updatedAt: LONG_AGO });

      const { body } = await createTickets({ issueIds: [fresh, archived, ticketed], targetDate: TARGET_DATE });

      expect(body.created.map((i: { id: number }) => i.id)).toEqual([fresh]);
      expect(body.skipped).toEqual([
        { issueId: archived, reason: 'archived' },
        { issueId: ticketed, reason: 'already_has_ticket' },
      ]);
    });

    it('leaves a skipped issue untouched: same key, same status, same updated_at', async () => {
      const ticketed = await insertIssue(api.pool, { jiraKey: 'EXISTING-1', status: 'NEW', updatedAt: LONG_AGO });

      await createTickets({ issueIds: [ticketed], targetDate: TARGET_DATE });

      expect(await getIssue(ticketed)).toMatchObject({ jiraKey: 'EXISTING-1', status: 'NEW' });
      expect(await readUpdatedAt(api.pool, ticketed)).toBe(LONG_AGO);
    });
  });

  describe('bad requests', () => {
    it('returns 404 and creates nothing when any id does not exist', async () => {
      const real = await issueWithStatus('NEW');

      const { status } = await createTickets({ issueIds: [real, 424242], targetDate: TARGET_DATE });

      expect(status).toBe(HTTP_STATUS.NOT_FOUND);
      expect((await getIssue(real)).jiraKey).toBeNull();
    });

    it.each([
      ['an empty list', { issueIds: [], targetDate: TARGET_DATE }],
      ['a missing list', { targetDate: TARGET_DATE }],
      ['ids that are not numbers', { issueIds: ['a'], targetDate: TARGET_DATE }],
      ['too many ids', { issueIds: Array.from({ length: TICKETS_PER_REQUEST_MAX + 1 }, (_, i) => i + 1), targetDate: TARGET_DATE }],
      ['a missing target date', { issueIds: [1] }],
      ['a malformed target date', { issueIds: [1], targetDate: 'next friday' }],
      ['an impossible target date', { issueIds: [1], targetDate: '2026-02-31' }],
    ])('returns 400 for %s', async (_label, body) => {
      const { status, body: response } = await createTickets(body);

      expect(status).toBe(HTTP_STATUS.BAD_REQUEST);
      expect(response.error.code).toBe('VALIDATION_ERROR');
    });
  });
});
