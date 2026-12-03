import type { Queryable } from '../db/pool.js';
import type { JobRun } from '../types.js';

const JOB_RUN_COLUMNS = `
  started_at AS "ranAt", duration_ms AS "durationMs",
  issues_checked AS "issuesChecked", issues_changed AS "issuesChanged"`;

export const insertJobRun = async (
  db: Queryable,
  jobName: string,
  run: { startedAt: Date; durationMs: number; issuesChecked: number; issuesChanged: number },
): Promise<JobRun> => {
  const { rows } = await db.query<JobRun>(
    `INSERT INTO job_runs (job_name, started_at, duration_ms, issues_checked, issues_changed)
     VALUES ($1, $2, $3, $4, $5)
     RETURNING ${JOB_RUN_COLUMNS}`,
    [jobName, run.startedAt, run.durationMs, run.issuesChecked, run.issuesChanged],
  );
  return rows[0]!;
};

export const findLastJobRun = async (db: Queryable, jobName: string): Promise<JobRun | null> => {
  const { rows } = await db.query<JobRun>(
    `SELECT ${JOB_RUN_COLUMNS} FROM job_runs WHERE job_name = $1 ORDER BY started_at DESC, id DESC LIMIT 1`,
    [jobName],
  );
  return rows[0] ?? null;
};
