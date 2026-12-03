import type pg from 'pg';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { SUPPORT_WEIGHT } from '../constants.js';
import { createFreshTestPool } from '../test/db.js';
import { insertFeedbackRow, insertIssue, insertUser, truncateAll } from '../test/fixtures.js';
import { findIssueById, recomputeIssueCounts } from './issueRepo.js';

const LONG_AGO = '2020-01-01T00:00:00Z';

describe('recomputeIssueCounts', () => {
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

  const addSupport = async (name: string): Promise<void> => {
    const userId = await insertUser(pool, name);
    await pool.query('INSERT INTO issue_support (issue_id, user_id) VALUES ($1, $2)', [issueId, userId]);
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

    expect((await findIssueById(pool, issueId))!.updatedAt.toISOString()).toBe('2020-01-01T00:00:00.000Z');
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
