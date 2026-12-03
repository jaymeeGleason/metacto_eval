import { ANONYMOUS_NAME } from '../../constants.js';

export interface SeedFeedback {
  // Ground-truth theme label. Used only by tests and the eval script; never stored in the database.
  group: string;
  title: string;
  description: string;
  submitterName: string;
  // Links to a seeded user. Omitted for anonymous submissions and external requesters
  // (for example people imported from Zendesk who have no account here).
  userName?: string;
  daysAgo: number;
}

const ANON = ANONYMOUS_NAME;

// Deliberately messy: typos, vague titles, shouting, feature requests mixed with bug reports,
// near-duplicates in different words, and cross-cutting items. Two themes are emerging:
// "perf" (slowness since the last release) and "sso" (enterprise security blockers).
export const SEED_FEEDBACK: SeedFeedback[] = [
  // --- perf: emerging, mostly in the last two weeks ---
  {
    group: 'perf',
    title: 'Dashboards take forever to load since last update',
    description:
      'Ever since the Nov release our main dashboard takes like 40 sec to load. It used to be about 5. We have 12 people waiting on this every morning.',
    submitterName: 'Elena Rossi',
    userName: 'Elena Rossi',
    daysAgo: 2,
  },
  {
    group: 'perf',
    title: 'app is SLOW',
    description: 'everything is slow today. reports, dashboards, whatever. please fix',
    submitterName: ANON,
    daysAgo: 1,
  },
  {
    group: 'perf',
    title: 'Report page times out for big accounts',
    description:
      'We have ~200k rows and the Monthly Revenue report just spins and then shows a 504 error. Support told us to filter by date but we need the full month for finance.',
    submitterName: 'Sarah Whitfield (Acme Corp)',
    daysAgo: 4,
  },
  {
    group: 'perf',
    title: 'Loading spinner never ends on Insights tab',
    description: 'Insights tab spinner sometimes never ends, have to refresh 2-3 times. Happens in Chrome and Safari.',
    submitterName: 'Ben Carter',
    userName: 'Ben Carter',
    daysAgo: 3,
  },
  {
    group: 'perf',
    title: 'Performance regression??',
    description:
      'Is anyone else seeing the slowness? Our whole finance team has complained this week. Page loads are > 30s now.',
    submitterName: 'Carla Gomez',
    userName: 'Carla Gomez',
    daysAgo: 6,
  },
  {
    group: 'perf',
    title: 'Filters on dashboard lag',
    description:
      'Changing a filter on the sales dashboard takes 10+ seconds to refresh. Before the update it was instant.',
    submitterName: 'Hiroshi Tanaka (Brightline)',
    daysAgo: 5,
  },
  {
    group: 'perf',
    title: 'Search takes 15 seconds to return results',
    description: 'Typed a customer name in the search box and waited forever. Search used to be quick.',
    submitterName: ANON,
    daysAgo: 8,
  },

  // --- export_data: a bug, a missing feature, and a format problem about the same thing ---
  {
    group: 'export_data',
    title: 'Export to CSV is missing columns',
    description:
      "When I export the customer table to CSV the 'Region' and 'Owner' columns aren't included. I have to copy paste them in by hand.",
    submitterName: 'Alice Nguyen',
    userName: 'Alice Nguyen',
    daysAgo: 30,
  },
  {
    group: 'export_data',
    title: 'CSV export hangs on large reports',
    description:
      "Clicked export on the 90 day report, it got stuck on 'Preparing...' for 10 minutes and then nothing downloaded.",
    submitterName: 'Dev Patel',
    userName: 'Dev Patel',
    daysAgo: 12,
  },
  {
    group: 'export_data',
    title: 'Please add Excel (.xlsx) export',
    description:
      'CSV opens weird in Excel with all the dates wrong. Can we get a real xlsx export? Finance only uses Excel.',
    submitterName: 'Frank Okafor',
    userName: 'Frank Okafor',
    daysAgo: 45,
  },
  {
    group: 'export_data',
    title: 'Dates exported in wrong format',
    description:
      'Exported dates come out as 2026-11-03T00:00:00Z which Excel doesnt understand. Need MM/DD/YYYY or at least an option',
    submitterName: ANON,
    daysAgo: 20,
  },
  {
    group: 'export_data',
    title: 'export button does nothing',
    description: 'I click Export and nothing happens. Using Firefox.',
    submitterName: ANON,
    daysAgo: 9,
  },

  // --- export_charts: related to export, but a different need (images, not data) ---
  {
    group: 'export_charts',
    title: 'Allow export of dashboard charts as PDF/PNG',
    description:
      'For board decks I screenshot the charts. Would love an export as PNG or PDF with the chart title included.',
    submitterName: 'Carla Gomez',
    userName: 'Carla Gomez',
    daysAgo: 60,
  },
  {
    group: 'export_charts',
    title: 'Download charts as images',
    description: 'I need to put charts in slides. Right now I use the snipping tool which looks terrible.',
    submitterName: 'Elena Rossi',
    userName: 'Elena Rossi',
    daysAgo: 25,
  },

  // --- sso: emerging enterprise security blockers ---
  {
    group: 'sso',
    title: 'Need SSO / SAML for our company',
    description:
      "Our security team won't approve rollout beyond the pilot without SAML SSO (Okta). This is a blocker for 300 seats.",
    submitterName: 'Lena Hoffmann (Contoso IT)',
    daysAgo: 14,
  },
  {
    group: 'sso',
    title: 'Okta integration',
    description:
      "Can you support logging in with Okta? We're onboarding 150 people and don't want to manage passwords for all of them.",
    submitterName: ANON,
    daysAgo: 10,
  },
  {
    group: 'sso',
    title: 'Single sign on',
    description: 'single sign on pls. also SCIM provisioning would be nice',
    submitterName: 'Ben Carter',
    userName: 'Ben Carter',
    daysAgo: 18,
  },
  {
    group: 'sso',
    title: 'Security review blocker: no SSO or enforced MFA',
    description:
      'Our InfoSec questionnaire flagged no SSO and no enforced MFA. Procurement is holding the renewal until we have a roadmap date.',
    submitterName: 'Carla Gomez',
    userName: 'Carla Gomez',
    daysAgo: 7,
  },
  {
    group: 'sso',
    title: 'Login with Google Workspace',
    description: 'Would be much easier if we could just sign in with our Google accounts.',
    submitterName: 'Frank Okafor',
    userName: 'Frank Okafor',
    daysAgo: 22,
  },

  // --- notifications: Slack, Teams, noisy email, threshold alerts ---
  {
    group: 'notifications',
    title: 'Slack alert when a report fails',
    description:
      "It'd be great to get a Slack message when a scheduled report fails or when a metric crosses a threshold.",
    submitterName: 'Alice Nguyen',
    userName: 'Alice Nguyen',
    daysAgo: 35,
  },
  {
    group: 'notifications',
    title: 'Notifications in Slack/Teams',
    description: 'We live in Slack. Please send notifications there instead of email.',
    submitterName: 'Dev Patel',
    userName: 'Dev Patel',
    daysAgo: 28,
  },
  {
    group: 'notifications',
    title: 'email notifications are too noisy',
    description: 'I get like 40 emails a day from the app. Let me choose what I get, or push it to Slack.',
    submitterName: ANON,
    daysAgo: 16,
  },
  {
    group: 'notifications',
    title: 'MS Teams webhook',
    description: "Do you have a Teams integration? We're not a Slack shop.",
    submitterName: 'Marcus Webb (Fabrikam)',
    daysAgo: 40,
  },
  {
    group: 'notifications',
    title: 'Threshold alerts',
    description: "Alert me when revenue drops 10% week over week. Via email or slack, don't care which.",
    submitterName: 'Elena Rossi',
    userName: 'Elena Rossi',
    daysAgo: 50,
  },

  // --- dark_mode ---
  {
    group: 'dark_mode',
    title: 'Dark mode please',
    description: 'I work late a lot and the white screen burns my eyes. Dark mode?',
    submitterName: ANON,
    daysAgo: 55,
  },
  {
    group: 'dark_mode',
    title: 'Add a dark theme',
    description: 'Every other tool we use has a dark theme. Can this one have one?',
    submitterName: 'Ben Carter',
    userName: 'Ben Carter',
    daysAgo: 70,
  },
  {
    group: 'dark_mode',
    title: 'eyes hurt at night',
    description: 'bright white UI at night is rough. night mode would be amazing',
    submitterName: ANON,
    daysAgo: 33,
  },
  {
    group: 'dark_mode',
    title: 'Dark mode for charts too',
    description:
      'If you do dark mode make sure the charts are readable. We run dashboards on a big wall display in the ops room.',
    submitterName: 'Frank Okafor',
    userName: 'Frank Okafor',
    daysAgo: 15,
  },

  // --- mobile ---
  {
    group: 'mobile',
    title: 'Mobile app',
    description: "Need to check dashboards from my phone when I'm on the road. Is there an app?",
    submitterName: 'Carla Gomez',
    userName: 'Carla Gomez',
    daysAgo: 80,
  },
  {
    group: 'mobile',
    title: 'Dashboards are unusable on phone',
    description: 'Opened the dashboard on my iPhone, the layout is broken and I cant scroll the table.',
    submitterName: ANON,
    daysAgo: 24,
  },
  {
    group: 'mobile',
    title: 'iPad support?',
    description: 'Our field team uses iPads. Charts get cut off in landscape.',
    submitterName: 'Dev Patel',
    userName: 'Dev Patel',
    daysAgo: 38,
  },
  {
    group: 'mobile',
    title: 'responsive layout',
    description: 'make site work on mobile',
    submitterName: ANON,
    daysAgo: 62,
  },

  // --- bulk_actions ---
  {
    group: 'bulk_actions',
    title: 'Bulk edit customers',
    description:
      'Updating owners one by one for 400 accounts took me a whole afternoon. We need bulk edit.',
    submitterName: 'Alice Nguyen',
    userName: 'Alice Nguyen',
    daysAgo: 42,
  },
  {
    group: 'bulk_actions',
    title: 'Select all + change status',
    description: 'Let me select multiple rows and change the status / owner in one go.',
    submitterName: ANON,
    daysAgo: 27,
  },
  {
    group: 'bulk_actions',
    title: 'Bulk archive',
    description: 'Cleaning up old test records and I can only archive them one at a time. Need to do many at once.',
    submitterName: 'Frank Okafor',
    userName: 'Frank Okafor',
    daysAgo: 19,
  },

  // --- search (a feature gap, distinct from the slow-search report in perf) ---
  {
    group: 'search',
    title: 'Search should support tags',
    description: 'I tag everything but cant search by tag.',
    submitterName: 'Elena Rossi',
    userName: 'Elena Rossi',
    daysAgo: 48,
  },
  {
    group: 'search',
    title: 'Better search filters',
    description: 'Search only matches titles. Let me search descriptions and comments too.',
    submitterName: 'Ben Carter',
    userName: 'Ben Carter',
    daysAgo: 36,
  },
  {
    group: 'search',
    title: 'Search by customer ID',
    description: "Support needs to search by customer ID, right now it doesn't find anything.",
    submitterName: 'Carla Gomez',
    userName: 'Carla Gomez',
    daysAgo: 13,
  },

  // --- scheduled_reports ---
  {
    group: 'scheduled_reports',
    title: 'Schedule weekly report email',
    description: 'I want the weekly KPI report to land in my inbox every Monday at 8 without me clicking anything.',
    submitterName: 'Dev Patel',
    userName: 'Dev Patel',
    daysAgo: 44,
  },
  {
    group: 'scheduled_reports',
    title: 'Automatic report delivery',
    description: 'Can reports be sent automatically to a list of people? Our execs never log in.',
    submitterName: ANON,
    daysAgo: 31,
  },
  {
    group: 'scheduled_reports',
    title: 'Digest email for managers',
    description: 'A short weekly digest of the top changes would be nice for managers.',
    submitterName: 'Alice Nguyen',
    userName: 'Alice Nguyen',
    daysAgo: 52,
  },

  // --- audit_log ---
  {
    group: 'audit_log',
    title: 'Audit log',
    description: 'Compliance needs to see who changed what and when. We have an audit coming up in Q1.',
    submitterName: 'Tom Becker (Northgate)',
    daysAgo: 21,
  },
  {
    group: 'audit_log',
    title: 'Who deleted my dashboard??',
    description:
      'A dashboard disappeared. There is no way to find out who deleted it or to restore it. We need history / an audit trail.',
    submitterName: 'Frank Okafor',
    userName: 'Frank Okafor',
    daysAgo: 11,
  },

  // --- singletons and noise ---
  {
    group: 'billing',
    title: 'Add VAT number to invoices',
    description: "Invoice PDFs don't show our VAT ID so our accountants reject them.",
    submitterName: 'Greta Lindqvist (Nordlys AB)',
    daysAgo: 26,
  },
  {
    group: 'typo',
    title: 'Typo on billing page',
    description: "billing page says 'Subscripton'",
    submitterName: ANON,
    daysAgo: 5,
  },
  {
    group: 'vague',
    title: "it's broken",
    description: 'doesnt work',
    submitterName: ANON,
    daysAgo: 2,
  },
  {
    group: 'noise',
    title: 'Unicorn mascot',
    description: 'Please add a unicorn mascot to the loading screen.',
    submitterName: ANON,
    daysAgo: 57,
  },
];
