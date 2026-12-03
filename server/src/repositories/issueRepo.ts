import { ISSUE_STATUSES, SUPPORT_WEIGHT, UNSET_PRIORITY } from '../constants.js';
import type { IssueStatus } from '../constants.js';
import type { Queryable } from '../db/pool.js';
import type { Issue, IssueFilters } from '../types.js';

// Aliased to camelCase here so no caller deals with snake_case. demand_score is numeric (a string
// in node-postgres), and target_date is a date (a local-time Date object), so both are converted in SQL.
const ISSUE_COLUMNS = `
  id, title, description, customer_need AS "customerNeed",
  feedback_count AS "feedbackCount", support_count AS "supportCount",
  demand_score::float8 AS "demandScore", priority, status, theme, scores,
  ai_source AS "aiSource", jira_key AS "jiraKey", jira_url AS "jiraUrl",
  to_char(target_date, 'YYYY-MM-DD') AS "targetDate",
  created_at AS "createdAt", updated_at AS "updatedAt", archived_at AS "archivedAt"`;

// Most demand first. Ties go to the higher priority (an issue with no priority yet ranks last),
// then to the most recently updated, then by id so the order is always stable.
const ISSUE_ORDER = `
  ORDER BY demand_score DESC,
    CASE priority WHEN 'HIGH' THEN 3 WHEN 'MED' THEN 2 WHEN 'LOW' THEN 1 ELSE 0 END DESC,
    updated_at DESC,
    id ASC`;

// Builds a parameterised WHERE clause from the filters. Values always go through $n placeholders.
const buildWhere = (filters: IssueFilters): { clause: string; params: unknown[] } => {
  const conditions: string[] = [];
  const params: unknown[] = [];
  const placeholder = (value: unknown): string => {
    params.push(value);
    return `$${params.length}`;
  };

  if (!filters.includeArchived) conditions.push('archived_at IS NULL');

  if (filters.statuses?.length) {
    conditions.push(`status = ANY(${placeholder(filters.statuses)}::text[])`);
  }

  if (filters.priorities?.length) {
    const named = filters.priorities.filter((p) => p !== UNSET_PRIORITY);
    const parts: string[] = [];
    if (named.length) parts.push(`priority = ANY(${placeholder(named)}::text[])`);
    if (filters.priorities.includes(UNSET_PRIORITY)) parts.push('priority IS NULL');
    conditions.push(`(${parts.join(' OR ')})`);
  }

  // Both bounds are inclusive calendar days in UTC: the "to" day runs up to the start of the next day.
  if (filters.updatedFrom) {
    conditions.push(`updated_at >= (${placeholder(filters.updatedFrom)}::date)::timestamp AT TIME ZONE 'UTC'`);
  }
  if (filters.updatedTo) {
    conditions.push(
      `updated_at < ((${placeholder(filters.updatedTo)}::date + 1)::timestamp AT TIME ZONE 'UTC')`,
    );
  }

  return { clause: conditions.length ? `WHERE ${conditions.join(' AND ')}` : '', params };
};

export const listIssues = async (db: Queryable, filters: IssueFilters): Promise<Issue[]> => {
  const { clause, params } = buildWhere(filters);
  const { rows } = await db.query<Issue>(`SELECT ${ISSUE_COLUMNS} FROM issues ${clause} ${ISSUE_ORDER}`, params);
  return rows;
};

export const countIssues = async (db: Queryable, filters: IssueFilters): Promise<number> => {
  const { clause, params } = buildWhere(filters);
  const { rows } = await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM issues ${clause}`, params);
  return rows[0]!.n;
};

export const countIssuesByStatus = async (
  db: Queryable,
  filters: IssueFilters,
): Promise<Record<IssueStatus, number>> => {
  const { clause, params } = buildWhere(filters);
  const { rows } = await db.query<{ status: IssueStatus; n: number }>(
    `SELECT status, count(*)::int AS n FROM issues ${clause} GROUP BY status`,
    params,
  );
  const counts = Object.fromEntries(ISSUE_STATUSES.map((status) => [status, 0])) as Record<IssueStatus, number>;
  for (const row of rows) counts[row.status] = row.n;
  return counts;
};

export const findIssueById = async (db: Queryable, id: number): Promise<Issue | null> => {
  const { rows } = await db.query<Issue>(`SELECT ${ISSUE_COLUMNS} FROM issues WHERE id = $1`, [id]);
  return rows[0] ?? null;
};

// created_at and updated_at come from column defaults, so updated_at is filled on create.
export const insertIssue = async (
  db: Queryable,
  input: { title: string; description: string },
): Promise<number> => {
  const { rows } = await db.query<{ id: number }>(
    'INSERT INTO issues (title, description) VALUES ($1, $2) RETURNING id',
    [input.title, input.description],
  );
  return rows[0]!.id;
};

// Recomputes the counts and demand score from the source rows. Safe to run any number of times.
// updated_at moves only when a count actually changed, so a refresh that finds nothing new does not
// make every issue look freshly updated (that would defeat the "last updated" filter).
export const recomputeIssueCounts = async (db: Queryable, issueId: number): Promise<void> => {
  await db.query(
    `WITH counts AS (
       SELECT (SELECT count(*) FROM feedback WHERE issue_id = $1 AND archived_at IS NULL)::int AS feedback,
              (SELECT count(*) FROM issue_support WHERE issue_id = $1)::int AS support
     )
     UPDATE issues SET
       feedback_count = counts.feedback,
       support_count = counts.support,
       demand_score = counts.feedback + $2::numeric * counts.support,
       updated_at = CASE
         WHEN issues.feedback_count <> counts.feedback OR issues.support_count <> counts.support THEN now()
         ELSE issues.updated_at
       END
     FROM counts
     WHERE issues.id = $1`,
    [issueId, SUPPORT_WEIGHT],
  );
};
