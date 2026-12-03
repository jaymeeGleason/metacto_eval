import type { IssueStatus, Priority } from '../../constants.js';

// What a PM and the team have already done with each theme, so the demo shows every kind of issue:
// busy and quiet, new and shipped, with and without a ticket. Keyed by the seed's ground-truth theme
// label. Anything not listed here stays NEW with no priority.
//
// STUB, like the one-issue-per-theme grouping in seed.ts: once AI triage creates the issues, this overlay
// will be applied on top of whatever it produces.
export interface DemoIssueState {
  status: IssueStatus;
  priority?: Priority;
  // Gives the issue a mock ticket with a target date this many days from the seed time.
  ticketTargetInDays?: number;
  // Users who said "Me too". Never someone who reported the theme themselves.
  supporters?: string[];
}

export const SEED_DEMO_STATE: Record<string, DemoIssueState> = {
  perf: { status: 'IN_PROGRESS', priority: 'HIGH', supporters: ['Alice Nguyen', 'Dev Patel', 'Frank Okafor'] },
  sso: {
    status: 'PLANNED',
    priority: 'HIGH',
    ticketTargetInDays: 45,
    supporters: ['Alice Nguyen', 'Priya Shah'],
  },
  export_data: { status: 'IN_BACKLOG', priority: 'MED', ticketTargetInDays: 75, supporters: ['Elena Rossi'] },
  dark_mode: { status: 'SHIPPED', priority: 'MED', supporters: ['Alice Nguyen'] },
  notifications: { status: 'UNDER_REVIEW', supporters: ['Ben Carter', 'Frank Okafor'] },
  noise: { status: 'DECLINED', priority: 'LOW' },
  mobile: { status: 'NEW', supporters: ['Alice Nguyen'] },
  search: { status: 'NEW', supporters: ['Dev Patel'] },
  scheduled_reports: { status: 'NEW', supporters: ['Elena Rossi'] },
};
