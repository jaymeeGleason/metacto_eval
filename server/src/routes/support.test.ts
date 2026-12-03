import { beforeEach, describe, expect, it } from 'vitest';
import { API_ROUTES, HTTP_STATUS, SUPPORT_WEIGHT } from '../constants.js';
import { useTestApi } from '../test/api.js';
import {
  insertFeedbackRow,
  insertIssue,
  insertPmAndUser,
  insertUser,
  LONG_AGO,
  readUpdatedAt,
  resetUpdatedAt,
} from '../test/fixtures.js';

describe('"Me too": PUT and DELETE /api/issues/:id/support', () => {
  const api = useTestApi();
  let pmId: number;
  let userId: number;
  let issueId: number;

  beforeEach(async () => {
    ({ pmId, userId } = await insertPmAndUser(api.pool));
    // Two real reports, with the stored counts already matching them, so demand is 2 before anyone says
    // "me too" and a no-op really is a no-op (nothing for the recompute to correct).
    issueId = await insertIssue(api.pool, { feedbackCount: 2, demandScore: 2, updatedAt: LONG_AGO });
    await insertFeedbackRow(api.pool, { issueId });
    await insertFeedbackRow(api.pool, { issueId });
  });

  // `as` is the caller: a user id, or null for "not logged in". (Not undefined: that would trigger the default.)
  const support = (method: 'PUT' | 'DELETE', as: number | null = userId, id: number | string = issueId) =>
    api.request(`${API_ROUTES.ISSUES}/${id}/support`, { method, userId: as ?? undefined });

  describe('who may call it', () => {
    it('returns 401 with no user', async () => {
      expect((await support('PUT', null)).status).toBe(HTTP_STATUS.UNAUTHORIZED);
      expect((await support('DELETE', null)).status).toBe(HTTP_STATUS.UNAUTHORIZED);
    });

    it('accepts any logged-in user, PMs included', async () => {
      expect((await support('PUT', userId)).status).toBe(HTTP_STATUS.OK);
      expect((await support('PUT', pmId)).status).toBe(HTTP_STATUS.OK);
    });
  });

  describe('PUT (add)', () => {
    it('adds one support and raises demand by the support weight', async () => {
      const { body } = await support('PUT');

      expect(body.issue).toMatchObject({
        feedbackCount: 2,
        supportCount: 1,
        demandScore: 2 + SUPPORT_WEIGHT,
      });
    });

    it('counts different users separately', async () => {
      await support('PUT', userId);
      const { body } = await support('PUT', pmId);

      expect(body.issue).toMatchObject({ supportCount: 2, demandScore: 2 + 2 * SUPPORT_WEIGHT });
    });

    it('is idempotent: the same user twice is still one support, and updated_at is not bumped again', async () => {
      await support('PUT');
      await resetUpdatedAt(api.pool, issueId);

      const { status, body } = await support('PUT');

      expect(status).toBe(HTTP_STATUS.OK);
      expect(body.issue.supportCount).toBe(1);
      expect(await readUpdatedAt(api.pool, issueId)).toBe(LONG_AGO);
    });

    it('bumps updated_at when support is added', async () => {
      await support('PUT');

      expect(await readUpdatedAt(api.pool, issueId)).not.toBe(LONG_AGO);
    });
  });

  describe('DELETE (remove)', () => {
    it('removes the support and lowers demand again', async () => {
      await support('PUT');

      const { body } = await support('DELETE');

      expect(body.issue).toMatchObject({ supportCount: 0, demandScore: 2 });
    });

    it('only removes the caller own support', async () => {
      await support('PUT', userId);
      await support('PUT', pmId);

      const { body } = await support('DELETE', userId);

      expect(body.issue.supportCount).toBe(1);
    });

    it('bumps updated_at when support is removed', async () => {
      await support('PUT');
      await resetUpdatedAt(api.pool, issueId);

      await support('DELETE');

      expect(await readUpdatedAt(api.pool, issueId)).not.toBe(LONG_AGO);
    });

    it('is a harmless no-op when there is nothing to remove', async () => {
      const { status, body } = await support('DELETE');

      expect(status).toBe(HTTP_STATUS.OK);
      expect(body.issue.supportCount).toBe(0);
      expect(await readUpdatedAt(api.pool, issueId)).toBe(LONG_AGO);
    });
  });

  describe('bad targets', () => {
    it('returns 404 for a missing issue', async () => {
      expect((await support('PUT', userId, 424242)).status).toBe(HTTP_STATUS.NOT_FOUND);
      expect((await support('DELETE', userId, 424242)).status).toBe(HTTP_STATUS.NOT_FOUND);
    });

    it('returns 400 for a non-numeric id', async () => {
      expect((await support('PUT', userId, 'abc')).status).toBe(HTTP_STATUS.BAD_REQUEST);
    });

    it('returns 409 for an archived issue, and changes nothing', async () => {
      const archivedId = await insertIssue(api.pool, { archived: true, updatedAt: LONG_AGO });
      const other = await insertUser(api.pool, 'Other');

      const { status, body } = await support('PUT', other, archivedId);

      expect(status).toBe(HTTP_STATUS.CONFLICT);
      expect(body.error.code).toBe('CONFLICT');
      expect(await readUpdatedAt(api.pool, archivedId)).toBe(LONG_AGO);
    });
  });

  // The Issues page needs to know which "Me too" buttons are already pressed for the logged-in user.
  describe('GET /api/issues: supportedIssueIds', () => {
    const list = (as: number | null, query = '') =>
      api.request(`${API_ROUTES.ISSUES}${query}`, { userId: as ?? undefined });

    it('is empty for an anonymous visitor', async () => {
      await support('PUT', userId);

      expect((await list(null)).body.supportedIssueIds).toEqual([]);
    });

    it('lists the issues this user supports, lowest id first', async () => {
      const second = await insertIssue(api.pool);
      await support('PUT', userId, second);
      await support('PUT', userId, issueId);

      expect((await list(userId)).body.supportedIssueIds).toEqual([issueId, second]);
    });

    it("does not include other users' support", async () => {
      await support('PUT', pmId);

      expect((await list(userId)).body.supportedIssueIds).toEqual([]);
    });

    it('drops an issue once the user removes their support', async () => {
      await support('PUT', userId);
      await support('DELETE', userId);

      expect((await list(userId)).body.supportedIssueIds).toEqual([]);
    });

    it('does not depend on the list filters', async () => {
      await support('PUT', userId);

      const { body } = await list(userId, '?status=SHIPPED');

      expect(body.issues).toEqual([]);
      expect(body.supportedIssueIds).toEqual([issueId]);
    });
  });
});
