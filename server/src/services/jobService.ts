import { REFRESH_JOB_NAME } from '../constants.js';
import type { Db } from '../db/pool.js';
import { recomputeIssueCounts } from '../repositories/issueRepo.js';
import { findLastJobRun, insertJobRun } from '../repositories/jobRunRepo.js';
import type { JobRun } from '../types.js';

// "Refresh now": recompute counts and demand for every issue, then record that it ran.
// Later chunks add rescoring and theme detection to this same run.
export const runRefresh = async (pool: Db): Promise<JobRun> => {
  const startedAt = new Date();
  const timer = performance.now();
  const { checked, changed } = await recomputeIssueCounts(pool);
  return insertJobRun(pool, REFRESH_JOB_NAME, {
    startedAt,
    durationMs: Math.round(performance.now() - timer),
    issuesChecked: checked,
    issuesChanged: changed,
  });
};

export const getLastRefresh = (pool: Db): Promise<JobRun | null> => findLastJobRun(pool, REFRESH_JOB_NAME);
