import { beforeEach, describe, expect, it } from 'vitest';
import { API_ROUTES, HTTP_STATUS } from '../constants.js';
import { useTestApi } from '../test/api.js';
import { insertIssue, insertPmAndUser, LONG_AGO, readUpdatedAt } from '../test/fixtures.js';

describe('PATCH /api/issues/:id (PM only)', () => {
  const api = useTestApi();
  let pmId: number;
  let userId: number;
  let issueId: number;

  beforeEach(async () => {
    ({ pmId, userId } = await insertPmAndUser(api.pool));
    issueId = await insertIssue(api.pool, { updatedAt: LONG_AGO });
  });

  // `as` is the caller: a user id, or null for "not logged in". (Not undefined: that would trigger the default.)
  const patch = (body: unknown, as: number | null = pmId, id: number | string = issueId) =>
    api.request(`${API_ROUTES.ISSUES}/${id}`, { method: 'PATCH', body, userId: as ?? undefined });

  const listedTitles = async (query = ''): Promise<string[]> => {
    const { body } = await api.request(`${API_ROUTES.ISSUES}${query}`);
    return body.issues.map((i: { title: string }) => i.title);
  };

  describe('who may call it', () => {
    it('returns 401 with no user, 403 for a regular user, 200 for a PM', async () => {
      const anonymous = await patch({ priority: 'HIGH' }, null);
      const regular = await patch({ priority: 'HIGH' }, userId);
      const pm = await patch({ priority: 'HIGH' }, pmId);

      expect(anonymous.status).toBe(HTTP_STATUS.UNAUTHORIZED);
      expect(regular.status).toBe(HTTP_STATUS.FORBIDDEN);
      expect(pm.status).toBe(HTTP_STATUS.OK);
    });

    it('changes nothing when the caller is rejected', async () => {
      await patch({ priority: 'HIGH' }, userId);

      expect(await readUpdatedAt(api.pool, issueId)).toBe(LONG_AGO);
    });
  });

  describe('what it changes', () => {
    it('sets and clears priority', async () => {
      const set = await patch({ priority: 'MED' });
      const cleared = await patch({ priority: null });

      expect(set.body.issue.priority).toBe('MED');
      expect(cleared.body.issue.priority).toBeNull();
    });

    it('lets a PM set any status, including moving backwards', async () => {
      const shipped = await patch({ status: 'SHIPPED' });
      const backToNew = await patch({ status: 'NEW' });

      expect(shipped.body.issue.status).toBe('SHIPPED');
      expect(backToNew.body.issue.status).toBe('NEW');
    });

    it('archives an issue: hidden from the default list, visible with include_archived', async () => {
      await patch({ archived: true });

      expect(await listedTitles()).toEqual([]);
      expect(await listedTitles('?include_archived=true')).toEqual(['An issue']);
    });
  });

  describe('updated_at', () => {
    it('is bumped by a real change', async () => {
      await patch({ priority: 'HIGH' });

      expect(await readUpdatedAt(api.pool, issueId)).not.toBe(LONG_AGO);
    });

    it('is left alone when the value is already set, and the call still succeeds', async () => {
      await patch({ priority: 'HIGH' });
      await api.pool.query('UPDATE issues SET updated_at = $1', [LONG_AGO]);

      const again = await patch({ priority: 'HIGH' });

      expect(again.status).toBe(HTTP_STATUS.OK);
      expect(await readUpdatedAt(api.pool, issueId)).toBe(LONG_AGO);
    });
  });

  describe('bad requests', () => {
    it.each([
      ['an unknown priority', { priority: 'URGENT' }],
      ['an unknown status', { status: 'DONE' }],
      ['an empty body', {}],
      ['an unknown field', { priority: 'LOW', jiraKey: 'HACK-1' }],
      ['un-archiving (archive is one-way)', { archived: false }],
      ['a counter field that must never be edited directly', { feedbackCount: 99 }],
    ])('returns 400 for %s', async (_label, body) => {
      const { status, body: response } = await patch(body);

      expect(status).toBe(HTTP_STATUS.BAD_REQUEST);
      expect(response.error.code).toBe('VALIDATION_ERROR');
    });

    it('returns 404 for an issue that does not exist', async () => {
      expect((await patch({ priority: 'LOW' }, pmId, 424242)).status).toBe(HTTP_STATUS.NOT_FOUND);
    });

    it('returns 400 for a non-numeric id', async () => {
      expect((await patch({ priority: 'LOW' }, pmId, 'abc')).status).toBe(HTTP_STATUS.BAD_REQUEST);
    });
  });
});
