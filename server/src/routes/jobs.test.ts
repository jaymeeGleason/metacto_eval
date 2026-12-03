import { beforeEach, describe, expect, it } from 'vitest';
import { API_ROUTES, HTTP_STATUS, SUPPORT_WEIGHT } from '../constants.js';
import { useTestApi } from '../test/api.js';
import {
  insertFeedbackRow,
  insertIssue,
  insertPmAndUser,
  insertSupport,
  LONG_AGO,
  readUpdatedAt,
} from '../test/fixtures.js';

const REFRESH = `${API_ROUTES.JOBS}/refresh`;

describe('Refresh now: POST and GET /api/jobs/refresh', () => {
  const api = useTestApi();
  let pmId: number;
  let userId: number;

  beforeEach(async () => {
    ({ pmId, userId } = await insertPmAndUser(api.pool));
  });

  // `as` is the caller: a user id, or null for "not logged in". (Not undefined: that would trigger the default.)
  const refresh = (as: number | null = pmId) => api.request(REFRESH, { method: 'POST', userId: as ?? undefined });
  const lastRun = (as?: number) => api.request(REFRESH, { userId: as });
  const getIssue = async (id: number) => (await api.request(`${API_ROUTES.ISSUES}/${id}`)).body.issue;

  // An issue whose stored counts are wrong on purpose: 5 recorded, but really 1 report and 1 "me too".
  const issueWithStaleCounts = async (): Promise<number> => {
    const id = await insertIssue(api.pool, { feedbackCount: 5, demandScore: 5, updatedAt: LONG_AGO });
    await insertFeedbackRow(api.pool, { issueId: id });
    await insertSupport(api.pool, id, userId);
    return id;
  };

  // An issue whose stored counts are already right.
  const issueWithCorrectCounts = async (): Promise<number> => {
    const id = await insertIssue(api.pool, { feedbackCount: 1, demandScore: 1, updatedAt: LONG_AGO });
    await insertFeedbackRow(api.pool, { issueId: id });
    return id;
  };

  describe('POST (run it)', () => {
    it('returns 401 with no user, 403 for a regular user, 200 for a PM', async () => {
      expect((await refresh(null)).status).toBe(HTTP_STATUS.UNAUTHORIZED);
      expect((await refresh(userId)).status).toBe(HTTP_STATUS.FORBIDDEN);
      expect((await refresh(pmId)).status).toBe(HTTP_STATUS.OK);
    });

    it('recomputes counts and demand from the real feedback and "Me too" rows', async () => {
      const id = await issueWithStaleCounts();

      await refresh();

      expect(await getIssue(id)).toMatchObject({
        feedbackCount: 1,
        supportCount: 1,
        demandScore: 1 + SUPPORT_WEIGHT,
      });
    });

    it('moves updated_at only for issues whose values changed', async () => {
      const stale = await issueWithStaleCounts();
      const correct = await issueWithCorrectCounts();

      await refresh();

      expect(await readUpdatedAt(api.pool, stale)).not.toBe(LONG_AGO);
      expect(await readUpdatedAt(api.pool, correct)).toBe(LONG_AGO);
    });

    it('reports how many issues it checked (archived ones included) and how many changed', async () => {
      await issueWithStaleCounts();
      await issueWithCorrectCounts();
      await insertIssue(api.pool, { archived: true });

      const { body } = await refresh();

      expect(body.run).toMatchObject({ issuesChecked: 3, issuesChanged: 1 });
      expect(typeof body.run.durationMs).toBe('number');
      expect(body.run.ranAt).toBeTruthy();
    });

    it('a second refresh with nothing new changes nothing', async () => {
      const id = await issueWithStaleCounts();
      await refresh();
      await api.pool.query('UPDATE issues SET updated_at = $1', [LONG_AGO]);

      const { body } = await refresh();

      expect(body.run.issuesChanged).toBe(0);
      expect(await readUpdatedAt(api.pool, id)).toBe(LONG_AGO);
    });
  });

  describe('GET (when did it last run)', () => {
    it('returns null before any refresh has run', async () => {
      const { status, body } = await lastRun();

      expect(status).toBe(HTTP_STATUS.OK);
      expect(body).toEqual({ lastRun: null });
    });

    it('returns the most recent run, and is open to everyone including anonymous visitors', async () => {
      await issueWithStaleCounts();
      await refresh();
      const second = (await refresh()).body.run;

      const { status, body } = await lastRun(undefined);

      expect(status).toBe(HTTP_STATUS.OK);
      expect(body.lastRun).toEqual(second);
    });
  });
});
