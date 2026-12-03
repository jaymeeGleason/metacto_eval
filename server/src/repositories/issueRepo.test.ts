import type pg from 'pg';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { SUPPORT_WEIGHT } from '../constants.js';
import { createFreshTestPool } from '../test/db.js';
import {
  insertFeedbackRow,
  insertIssue,
  insertSupport,
  insertUser,
  LONG_AGO,
  readUpdatedAt,
  truncateAll,
} from '../test/fixtures.js';
import { findIssueById, recomputeIssueCounts, updateIssue } from './issueRepo.js';

describe('issueRepo', () => {
  let pool: pg.Pool;
  let issueId: number;

  beforeAll(async () => {
    pool = await createFreshTestPool();
  });

  afterAll(async () => {
    await pool.end();
  });

  beforeEach(async () => {
    await truncateAll(pool);
    issueId = await insertIssue(pool, { updatedAt: LONG_AGO });
  });

  describe('recomputeIssueCounts', () => {
    const addSupport = async (name: string): Promise<void> => {
      await insertSupport(pool, issueId, await insertUser(pool, name));
    };

    it('computes demand as feedback + weight * "Me too" support, ignoring archived feedback', async () => {
      await insertFeedbackRow(pool, { issueId });
      await insertFeedbackRow(pool, { issueId });
      await insertFeedbackRow(pool, { issueId, archived: true });
      await addSupport('a');
      await addSupport('b');
      await addSupport('c');

      await recomputeIssueCounts(pool, issueId);
      const issue = await findIssueById(pool, issueId);

      expect(issue).toMatchObject({ feedbackCount: 2, supportCount: 3, demandScore: 2 + SUPPORT_WEIGHT * 3 });
    });

    it('bumps updated_at when a count changes', async () => {
      await insertFeedbackRow(pool, { issueId });

      await recomputeIssueCounts(pool, issueId);

      expect((await findIssueById(pool, issueId))!.updatedAt.getTime()).toBeGreaterThan(Date.parse(LONG_AGO));
    });

    it('leaves updated_at alone when nothing changed, so a refresh does not make every issue look new', async () => {
      await insertFeedbackRow(pool, { issueId });
      await recomputeIssueCounts(pool, issueId);
      await pool.query('UPDATE issues SET updated_at = $1 WHERE id = $2', [LONG_AGO, issueId]);

      await recomputeIssueCounts(pool, issueId);

      expect(await readUpdatedAt(pool, issueId)).toBe(LONG_AGO);
    });

    it('is safe to run repeatedly', async () => {
      await insertFeedbackRow(pool, { issueId });
      await addSupport('a');

      await recomputeIssueCounts(pool, issueId);
      const first = await findIssueById(pool, issueId);
      await recomputeIssueCounts(pool, issueId);

      expect(await findIssueById(pool, issueId)).toEqual(first);
    });
  });

  // updateIssue is the single write path for PM edits and ticket creation. Its job is the updated_at
  // rule: bump only when a value really changes.
  describe('updateIssue', () => {
    it('sets priority and status and returns the updated issue', async () => {
      const issue = await updateIssue(pool, issueId, { priority: 'HIGH', status: 'PLANNED' });

      expect(issue).toMatchObject({ id: issueId, priority: 'HIGH', status: 'PLANNED' });
    });

    it('can clear the priority back to unset', async () => {
      await updateIssue(pool, issueId, { priority: 'LOW' });

      expect((await updateIssue(pool, issueId, { priority: null }))!.priority).toBeNull();
    });

    it('leaves fields that were not mentioned alone', async () => {
      await updateIssue(pool, issueId, { priority: 'MED', status: 'UNDER_REVIEW' });

      const issue = await updateIssue(pool, issueId, { status: 'PLANNED' });

      expect(issue).toMatchObject({ priority: 'MED', status: 'PLANNED' });
    });

    it('archives by setting archived_at', async () => {
      const issue = await updateIssue(pool, issueId, { archived: true });

      expect(issue!.archivedAt).toBeInstanceOf(Date);
    });

    it('stores a ticket: key, url, and target date', async () => {
      const issue = await updateIssue(pool, issueId, {
        ticket: { key: 'MOCK-1', url: 'https://mock-jira.invalid/browse/MOCK-1', targetDate: '2026-06-30' },
      });

      expect(issue).toMatchObject({
        jiraKey: 'MOCK-1',
        jiraUrl: 'https://mock-jira.invalid/browse/MOCK-1',
        targetDate: '2026-06-30',
      });
    });

    it('bumps updated_at when a value changes', async () => {
      await updateIssue(pool, issueId, { priority: 'HIGH' });

      expect(await readUpdatedAt(pool, issueId)).not.toBe(LONG_AGO);
    });

    it('leaves updated_at alone when every value is already what was asked for', async () => {
      await updateIssue(pool, issueId, { priority: 'HIGH', status: 'PLANNED', archived: true });
      await pool.query('UPDATE issues SET updated_at = $1 WHERE id = $2', [LONG_AGO, issueId]);
      const before = await findIssueById(pool, issueId);

      await updateIssue(pool, issueId, { priority: 'HIGH', status: 'PLANNED', archived: true });

      expect(await readUpdatedAt(pool, issueId)).toBe(LONG_AGO);
      // Archiving again must not move the original archive time either.
      expect((await findIssueById(pool, issueId))!.archivedAt).toEqual(before!.archivedAt);
    });

    it('returns null for an issue that does not exist', async () => {
      expect(await updateIssue(pool, 424242, { priority: 'HIGH' })).toBeNull();
    });
  });
});
