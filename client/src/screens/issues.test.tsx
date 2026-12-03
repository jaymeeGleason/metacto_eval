import { screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { CURRENT_USER_STORAGE_KEY } from '../constants';
import { createFakeApi, makeFeedback, makeIssue, makeNote, makeUser } from '../test/fakeApi';
import type { FakeApiData } from '../test/fakeApi';
import { renderApp } from '../test/renderApp';

const PM = makeUser({ id: 1, name: 'Pat PM', role: 'admin' });
const UMA = makeUser({ id: 2, name: 'Uma User' });

// Deliberately not in demand order: the screen must show the server's order, not sort again.
const SSO = makeIssue({ id: 3, title: 'SSO login', demandScore: 1, status: 'NEW', priority: 'LOW' });
const DARK_MODE = makeIssue({
  id: 1,
  title: 'Dark mode',
  description: 'People want a dark theme',
  demandScore: 4.5,
  feedbackCount: 4,
  supportCount: 1,
  status: 'PLANNED',
  priority: 'HIGH',
  jiraKey: 'MOCK-1',
  jiraUrl: 'https://mock-jira.invalid/browse/MOCK-1',
  targetDate: '2026-12-31',
});
const CSV = makeIssue({ id: 2, title: 'CSV export', demandScore: 2, status: 'UNDER_REVIEW', priority: null });

const baseData = (overrides: Partial<FakeApiData> = {}): Partial<FakeApiData> => ({
  users: [PM, UMA],
  issues: [SSO, DARK_MODE, CSV],
  ...overrides,
});

// Everyone's row for an issue, found through its title button.
const rowOf = async (title: string): Promise<HTMLElement> => {
  const row = (await screen.findByRole('button', { name: title })).closest('tr');
  if (!row) throw new Error(`No table row for "${title}"`);
  return row;
};

const loginAs = (userId: number) => localStorage.setItem(CURRENT_USER_STORAGE_KEY, String(userId));

describe('Issues table', () => {
  it('shows a loading message until the issues arrive', async () => {
    renderApp({ data: baseData() });

    expect(screen.getByText('Loading issues...')).toBeInTheDocument();
    await rowOf('SSO login');
    expect(screen.queryByText('Loading issues...')).not.toBeInTheDocument();
  });

  it("lists issues in the server's order", async () => {
    renderApp({ data: baseData() });

    await rowOf('SSO login');
    const titles = screen
      .getAllByRole('button', { name: /^(SSO login|Dark mode|CSV export)$/ })
      .map((button) => button.textContent);

    expect(titles).toEqual(['SSO login', 'Dark mode', 'CSV export']);
  });

  it('shows demand, status and priority for each issue, with "Unset" when there is no priority', async () => {
    renderApp({ data: baseData() });

    const dark = within(await rowOf('Dark mode'));
    expect(dark.getByText('4.5')).toBeInTheDocument();
    expect(dark.getByText('Planned')).toBeInTheDocument();
    expect(dark.getByText('High')).toBeInTheDocument();

    const csv = within(await rowOf('CSV export'));
    expect(csv.getByText('2')).toBeInTheDocument();
    expect(csv.getByText('Under review')).toBeInTheDocument();
    expect(csv.getByText('Unset')).toBeInTheDocument();
  });

  it('counts reports and "Me too" under the demand, with "1 report" in the singular', async () => {
    renderApp({ data: baseData() });

    expect(within(await rowOf('Dark mode')).getByText('4 reports, 1 me too')).toBeInTheDocument();
    expect(within(await rowOf('CSV export')).getByText('1 report, 0 me too')).toBeInTheDocument();
  });

  it('shows the ticket key as a link, and the target date, only once a ticket exists', async () => {
    renderApp({ data: baseData() });

    const dark = within(await rowOf('Dark mode'));
    expect(dark.getByRole('link', { name: 'MOCK-1' })).toHaveAttribute('href', 'https://mock-jira.invalid/browse/MOCK-1');
    expect(dark.getByText('2026-12-31')).toBeInTheDocument();

    expect(within(await rowOf('CSV export')).queryByRole('link')).not.toBeInTheDocument();
  });

  it('says so when there is nothing to show', async () => {
    renderApp({ data: baseData({ issues: [] }) });

    expect(await screen.findByText('No issues match these filters.')).toBeInTheDocument();
  });

  it("explains a bad date range with the server's validation details, not just \"Invalid request\"", async () => {
    const api = createFakeApi(baseData());
    api.fail('GET', '/api/issues', 400, 'Invalid request', Infinity, [
      { path: 'updated_from', message: 'updated_from must be on or before updated_to' },
    ]);
    renderApp({ api, route: '/issues?updated_from=2026-12-01&updated_to=2026-11-01' });

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Could not load issues: Invalid request: updated_from must be on or before updated_to',
    );
  });

  it('shows the error and a Retry button that tries again', async () => {
    const api = createFakeApi(baseData());
    api.fail('GET', '/api/issues', 500, 'Database is down', 1);
    const { user } = renderApp({ api });

    expect(await screen.findByRole('alert')).toHaveTextContent('Could not load issues: Database is down');

    await user.click(screen.getByRole('button', { name: 'Retry' }));

    await rowOf('SSO login');
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });
});

describe('expanding an issue', () => {
  const detailData = () =>
    baseData({
      feedback: {
        1: [
          makeFeedback({ id: 10, issueId: 1, title: 'Wants a dark theme', submitterName: 'Anonymous' }),
          makeFeedback({ id: 11, issueId: 1, title: 'Night mode please', submitterName: 'Dana' }),
        ],
      },
      notes: { 1: [makeNote({ id: 1, authorName: 'Pat PM', note: 'Discussed with design' })] },
    });

  it("shows the issue's summary, every feedback item with who sent it, and the notes", async () => {
    const { user } = renderApp({ data: detailData() });

    await user.click(await screen.findByRole('button', { name: 'Dark mode' }));

    expect(await screen.findByText('Wants a dark theme')).toBeInTheDocument();
    expect(screen.getByText('by Anonymous')).toBeInTheDocument();
    expect(screen.getByText('Night mode please')).toBeInTheDocument();
    expect(screen.getByText('by Dana')).toBeInTheDocument();
    expect(screen.getByText('People want a dark theme')).toBeInTheDocument();
    expect(screen.getByText('Discussed with design')).toBeInTheDocument();
    expect(screen.getByText('Pat PM')).toBeInTheDocument();
  });

  it('does not load anything until a row is opened', async () => {
    const { api } = renderApp({ data: detailData() });

    await rowOf('Dark mode');

    expect(api.callsTo('GET', '/api/feedback/1')).toHaveLength(0);
    expect(api.callsTo('GET', '/api/issues/1')).toHaveLength(0);
  });

  it('collapses again on a second click', async () => {
    const { user } = renderApp({ data: detailData() });
    const toggle = await screen.findByRole('button', { name: 'Dark mode' });
    expect(toggle).toHaveAttribute('aria-expanded', 'false');

    await user.click(toggle);
    await screen.findByText('Wants a dark theme');
    expect(toggle).toHaveAttribute('aria-expanded', 'true');

    await user.click(toggle);
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByText('Wants a dark theme')).not.toBeInTheDocument();
  });

  it('shows an error if the details cannot be loaded', async () => {
    const api = createFakeApi(detailData());
    api.fail('GET', '/api/feedback/1', 500, 'Something broke');
    const { user } = renderApp({ api });

    await user.click(await screen.findByRole('button', { name: 'Dark mode' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Could not load details: Something broke');
  });
});

describe('"Me too"', () => {
  const meTooIn = async (title: string) => within(await rowOf(title)).findByRole('button', { name: 'Me too' });

  it('is not offered to an anonymous visitor', async () => {
    renderApp({ data: baseData() });

    await rowOf('Dark mode');

    expect(screen.queryByRole('button', { name: 'Me too' })).not.toBeInTheDocument();
  });

  it('is offered to a logged-in user, pressed only on issues they already support', async () => {
    loginAs(2);
    renderApp({ data: baseData({ supported: { 2: [1] } }) });

    expect(await meTooIn('Dark mode')).toHaveAttribute('aria-pressed', 'true');
    expect(await meTooIn('CSV export')).toHaveAttribute('aria-pressed', 'false');
  });

  it('adds support on a click and shows the new demand', async () => {
    loginAs(2);
    const { api, user } = renderApp({ data: baseData() });

    await user.click(await meTooIn('SSO login'));

    await waitFor(async () => expect(await meTooIn('SSO login')).toHaveAttribute('aria-pressed', 'true'));
    expect(api.callsTo('PUT', '/api/issues/3/support')).toHaveLength(1);
    expect(api.callsTo('PUT', '/api/issues/3/support')[0]!.userId).toBe('2');
    expect(within(await rowOf('SSO login')).getByText('1.5')).toBeInTheDocument();
  });

  it('removes support on a second click and shows the lower demand', async () => {
    loginAs(2);
    const { api, user } = renderApp({ data: baseData({ supported: { 2: [1] } }) });

    await user.click(await meTooIn('Dark mode'));

    await waitFor(async () => expect(await meTooIn('Dark mode')).toHaveAttribute('aria-pressed', 'false'));
    expect(api.callsTo('DELETE', '/api/issues/1/support')).toHaveLength(1);
    expect(within(await rowOf('Dark mode')).getByText('4')).toBeInTheDocument();
  });

  it('is offered to PMs too', async () => {
    loginAs(1);
    renderApp({ data: baseData() });

    expect(await meTooIn('Dark mode')).toBeInTheDocument();
  });

  it('is not offered on an archived issue', async () => {
    loginAs(2);
    const archived = makeIssue({ id: 9, title: 'Old idea', archivedAt: '2026-11-01T00:00:00.000Z' });
    renderApp({ route: '/issues?include_archived=true', data: baseData({ issues: [DARK_MODE, archived] }) });

    await meTooIn('Dark mode');

    expect(within(await rowOf('Old idea')).queryByRole('button', { name: 'Me too' })).not.toBeInTheDocument();
  });

  it("shows the server's error and leaves the button as it was", async () => {
    loginAs(2);
    const api = createFakeApi(baseData());
    api.fail('PUT', '/api/issues/3/support', 409, 'Issue is archived');
    const { user } = renderApp({ api });

    await user.click(await meTooIn('SSO login'));

    expect(await screen.findByRole('alert')).toHaveTextContent('Issue is archived');
    expect(await meTooIn('SSO login')).toHaveAttribute('aria-pressed', 'false');
  });
});

describe('PM-only fields', () => {
  it('are plain read-only text, even for a PM (the controls arrive in a later chunk)', async () => {
    loginAs(1);
    renderApp({ data: baseData() });

    const row = within(await rowOf('Dark mode'));
    await row.findByRole('button', { name: 'Me too' });

    expect(row.queryAllByRole('combobox')).toHaveLength(0);
    expect(screen.queryByRole('button', { name: /archive/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /refresh/i })).not.toBeInTheDocument();
  });
});
