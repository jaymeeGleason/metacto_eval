import { MS_PER_DAY, MS_PER_MINUTE, SUPPORT_WEIGHT } from '../../constants.js';
import { mockTicketFor } from '../../tickets/mockTicketProvider.js';
import type { Db } from '../pool.js';
import { withTransaction } from '../transaction.js';
import { SEED_DEMO_STATE } from './demoState.js';
import { SEED_FEEDBACK } from './feedback.js';
import type { SeedFeedback } from './feedback.js';
import { SEED_USERS } from './users.js';

export interface SeedSummary {
  users: number;
  feedback: number;
  issues: number;
  // "Me too" rows.
  supports: number;
}

// Spreads same-day requests apart so created_at values are distinct and the order is stable.
const MINUTES_BETWEEN_ROWS = 7;

interface DatedFeedback {
  item: SeedFeedback;
  createdAt: Date;
  userId: number | null;
}

const toDateOnly = (date: Date): string => date.toISOString().slice(0, 10);

// Wipes all app data and reloads users, feedback, issues and "Me too" rows.
//
// STUB: grouping by the seed's ground-truth theme label stands in for the AI triage pipeline, so the UI
// has realistic data (several people reporting one issue) before triage exists. The triage chunk replaces
// the grouping, and the demo overlay (statuses, tickets, "Me too") is applied on top of its result.
export const seedDatabase = (pool: Db, now: Date = new Date()): Promise<SeedSummary> =>
  withTransaction(pool, async (client) => {
    await client.query('TRUNCATE job_runs, issue_support, notes, feedback, issues, users RESTART IDENTITY CASCADE');

    const userIdsByName = new Map<string, number>();
    for (const user of SEED_USERS) {
      const { rows } = await client.query<{ id: number }>(
        'INSERT INTO users (name, role) VALUES ($1, $2) RETURNING id',
        [user.name, user.role],
      );
      userIdsByName.set(user.name, rows[0]!.id);
    }
    const userIdFor = (name: string): number => {
      const id = userIdsByName.get(name);
      if (id === undefined) throw new Error(`Seed refers to unknown user "${name}"`);
      return id;
    };

    // Themes keep the order of their first request in the seed file (Map keeps insertion order).
    const themes = new Map<string, DatedFeedback[]>();
    for (const [index, item] of SEED_FEEDBACK.entries()) {
      const createdAt = new Date(
        now.getTime() - item.daysAgo * MS_PER_DAY - index * MINUTES_BETWEEN_ROWS * MS_PER_MINUTE,
      );
      const userId = item.userName ? userIdFor(item.userName) : null;
      themes.set(item.group, [...(themes.get(item.group) ?? []), { item, createdAt, userId }]);
    }

    let supports = 0;
    for (const [group, requests] of themes) {
      const headline = requests[0]!.item;
      const times = requests.map((request) => request.createdAt.getTime());
      const demo = SEED_DEMO_STATE[group];
      const supporterIds = (demo?.supporters ?? []).map(userIdFor);
      // Counts are stored already correct, so a Refresh on fresh seed data finds nothing to change.
      const demandScore = requests.length + SUPPORT_WEIGHT * supporterIds.length;

      // The issue starts when its first request arrived and was last updated by its latest one.
      const { rows } = await client.query<{ id: number }>(
        `INSERT INTO issues (title, description, feedback_count, support_count, demand_score, status, priority,
                             created_at, updated_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9) RETURNING id`,
        [
          headline.title,
          headline.description,
          requests.length,
          supporterIds.length,
          demandScore,
          demo?.status ?? 'NEW',
          demo?.priority ?? null,
          new Date(Math.min(...times)),
          new Date(Math.max(...times)),
        ],
      );
      const issueId = rows[0]!.id;

      if (demo?.ticketTargetInDays !== undefined) {
        const ticket = mockTicketFor(issueId);
        await client.query('UPDATE issues SET jira_key = $2, jira_url = $3, target_date = $4 WHERE id = $1', [
          issueId,
          ticket.key,
          ticket.url,
          toDateOnly(new Date(now.getTime() + demo.ticketTargetInDays * MS_PER_DAY)),
        ]);
      }

      for (const { item, createdAt, userId } of requests) {
        await client.query(
          `INSERT INTO feedback (user_id, submitter_name, issue_id, title, description, created_at, updated_at)
           VALUES ($1, $2, $3, $4, $5, $6, $6)`,
          [userId, item.submitterName, issueId, item.title, item.description, createdAt],
        );
      }
      for (const userId of supporterIds) {
        await client.query('INSERT INTO issue_support (issue_id, user_id) VALUES ($1, $2)', [issueId, userId]);
        supports += 1;
      }
    }

    return { users: SEED_USERS.length, feedback: SEED_FEEDBACK.length, issues: themes.size, supports };
  });
