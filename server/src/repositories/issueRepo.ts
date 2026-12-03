import { ISSUE_STATUSES, SUPPORT_WEIGHT, UNSET_PRIORITY } from '../constants.js';
import type { IssueStatus } from '../constants.js';
import type { Queryable } from '../db/pool.js';
import type { Issue, IssueChanges, IssueFilters } from '../types.js';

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

export const findIssuesByIds = async (db: Queryable, ids: number[]): Promise<Issue[]> => {
  const { rows } = await db.query<Issue>(`SELECT ${ISSUE_COLUMNS} FROM issues WHERE id = ANY($1::int[])`, [ids]);
  return rows;
};

// The single write path for PM edits and ticket creation. It owns the updated_at rule: the timestamp
// moves only when a value really changes, so saving the same value twice does not make an issue look
// freshly updated (which would defeat the "last updated" filter). Fields left out are not touched.
export const updateIssue = async (db: Queryable, id: number, changes: IssueChanges): Promise<Issue | null> => {
  const params: unknown[] = [id];
  const assignments: string[] = [];
  const differences: string[] = [];

  const assign = (column: string, value: unknown, cast: string): void => {
    params.push(value);
    const placeholder = `$${params.length}::${cast}`;
    assignments.push(`${column} = ${placeholder}`);
    differences.push(`${column} IS DISTINCT FROM ${placeholder}`);
  };

  if (changes.priority !== undefined) assign('priority', changes.priority, 'text');
  if (changes.status !== undefined) assign('status', changes.status, 'text');
  if (changes.archived) {
    // COALESCE keeps the original time when the issue is already archived.
    assignments.push('archived_at = COALESCE(archived_at, now())');
    differences.push('archived_at IS NULL');
  }
  if (changes.ticket) {
    assign('jira_key', changes.ticket.key, 'text');
    assign('jira_url', changes.ticket.url, 'text');
    assign('target_date', changes.ticket.targetDate, 'date');
  }
  if (assignments.length === 0) throw new Error('updateIssue needs at least one change');

  const { rows } = await db.query<Issue>(
    `UPDATE issues SET ${assignments.join(', ')},
       updated_at = CASE WHEN ${differences.join(' OR ')} THEN now() ELSE updated_at END
     WHERE id = $1
     RETURNING ${ISSUE_COLUMNS}`,
    params,
  );
  return rows[0] ?? null;
};

// A new note or anything else that counts as activity on the issue without changing its columns.
export const touchIssue = async (db: Queryable, id: number): Promise<void> => {
  await db.query('UPDATE issues SET updated_at = now() WHERE id = $1', [id]);
};

export interface RecomputeResult {
  // How many issues were looked at, and how many actually had a stored value change.
  checked: number;
  changed: number;
}

// Recomputes counts and demand score from the source rows, for one issue or (with no id) for all of
// them. Safe to run any number of times. Rows whose values are already right are not written at all,
// and updated_at moves only when a count changed, so a refresh that finds nothing new does not make
// every issue look freshly updated (that would defeat the "last updated" filter).
export const recomputeIssueCounts = async (db: Queryable, issueId?: number): Promise<RecomputeResult> => {
  const { rows } = await db.query<RecomputeResult>(
    `WITH counts AS (
       SELECT i.id,
              (SELECT count(*) FROM feedback f WHERE f.issue_id = i.id AND f.archived_at IS NULL)::int AS feedback,
              (SELECT count(*) FROM issue_support s WHERE s.issue_id = i.id)::int AS support
       FROM issues i
       WHERE $1::int IS NULL OR i.id = $1::int
     ), updated AS (
       UPDATE issues SET
         feedback_count = counts.feedback,
         support_count = counts.support,
         demand_score = counts.feedback + $2::numeric * counts.support,
         updated_at = CASE
           WHEN issues.feedback_count <> counts.feedback OR issues.support_count <> counts.support THEN now()
           ELSE issues.updated_at
         END
       FROM counts
       WHERE issues.id = counts.id
         AND (issues.feedback_count <> counts.feedback
              OR issues.support_count <> counts.support
              OR issues.demand_score <> counts.feedback + $2::numeric * counts.support)
       RETURNING issues.id
     )
     SELECT (SELECT count(*) FROM counts)::int AS checked, (SELECT count(*) FROM updated)::int AS changed`,
    [issueId ?? null, SUPPORT_WEIGHT],
  );
  return rows[0]!;
};
