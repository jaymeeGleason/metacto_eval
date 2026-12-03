import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { makeIssue, makeUser } from '../test/fakeApi';
import type { FakeApi } from '../test/fakeApi';
import { renderApp } from '../test/renderApp';

const ISSUES = [
  makeIssue({ id: 1, title: 'Dark mode', status: 'NEW', priority: 'HIGH' }),
  makeIssue({ id: 2, title: 'CSV export', status: 'NEW', priority: null }),
  makeIssue({ id: 3, title: 'SSO login', status: 'PLANNED', priority: 'LOW' }),
  makeIssue({ id: 4, title: 'Audit log', status: 'SHIPPED', priority: 'MED' }),
  makeIssue({ id: 5, title: 'Old idea', status: 'NEW', priority: 'LOW', archivedAt: '2026-11-01T00:00:00.000Z' }),
];
// 4 are visible by default; the archived one only shows with "Show archived".
const open = (route = '/issues') => renderApp({ route, data: { users: [makeUser({ id: 2 })], issues: ISSUES } });

const statusGroup = () => within(screen.getByRole('group', { name: 'Status' }));
const priorityGroup = () => within(screen.getByRole('group', { name: 'Priority' }));
const lastQuery = (api: FakeApi) => api.callsTo('GET', '/api/issues').at(-1)?.search;
const visibleTitles = () =>
  screen
    .queryAllByRole('button', { name: /^(Dark mode|CSV export|SSO login|Audit log|Old idea)$/ })
    .map((button) => button.textContent);

describe('filter options', () => {
  it('offers every status with the number of matching issues', async () => {
    open();

    await screen.findByRole('button', { name: 'Dark mode' });

    expect(statusGroup().getAllByRole('checkbox').map((box) => box.closest('label')?.textContent)).toEqual([
      'New (2)',
      'Under review (0)',
      'In backlog (0)',
      'Planned (1)',
      'In progress (0)',
      'Shipped (1)',
      'Declined (0)',
    ]);
  });

  it('offers each priority plus Unset', async () => {
    open();

    await screen.findByRole('button', { name: 'Dark mode' });

    expect(priorityGroup().getAllByRole('checkbox').map((box) => box.closest('label')?.textContent)).toEqual([
      'Low',
      'Medium',
      'High',
      'Unset',
    ]);
  });

  it('offers a last-updated range and the three presets', async () => {
    open();

    expect(await screen.findByLabelText('Updated from')).toHaveAttribute('type', 'date');
    expect(screen.getByLabelText('Updated to')).toHaveAttribute('type', 'date');
    for (const name of ['Last 7 days', 'Last 30 days', 'Last 90 days']) {
      expect(screen.getByRole('button', { name })).toBeInTheDocument();
    }
  });
});

describe('using the filters', () => {
  it('shows how many issues match out of all of them', async () => {
    const { user } = open();

    expect(await screen.findByText('4 of 4 issues')).toBeInTheDocument();

    await user.click(await screen.findByRole('checkbox', { name: 'New (2)' }));

    expect(await screen.findByText('2 of 4 issues')).toBeInTheDocument();
  });

  it('writes a status choice to the URL and asks the server for it', async () => {
    const { api, user, getSearch } = open();

    await user.click(await screen.findByRole('checkbox', { name: 'New (2)' }));

    expect(getSearch()).toBe('?status=NEW');
    await waitFor(() => expect(lastQuery(api)).toBe('status=NEW'));
    await waitFor(() => expect(visibleTitles()).toEqual(['Dark mode', 'CSV export']));
  });

  it('keeps every status count when a status is chosen', async () => {
    const { user } = open();

    await user.click(await screen.findByRole('checkbox', { name: 'New (2)' }));

    await waitFor(() => expect(visibleTitles()).toEqual(['Dark mode', 'CSV export']));
    expect(screen.getByRole('checkbox', { name: 'Planned (1)' })).toBeInTheDocument();
  });

  it('combines statuses and priorities, including Unset', async () => {
    const { api, user, getSearch } = open();

    await user.click(await screen.findByRole('checkbox', { name: 'New (2)' }));
    await user.click(screen.getByRole('checkbox', { name: 'Planned (1)' }));
    await user.click(priorityGroup().getByRole('checkbox', { name: 'Unset' }));

    expect(getSearch()).toBe('?status=NEW,PLANNED&priority=UNSET');
    await waitFor(() => expect(lastQuery(api)).toBe('status=NEW,PLANNED&priority=UNSET'));
    await waitFor(() => expect(visibleTitles()).toEqual(['CSV export']));
  });

  it('removes a choice from the URL when it is unticked', async () => {
    const { user, getSearch } = open();
    const box = await screen.findByRole('checkbox', { name: 'New (2)' });

    await user.click(box);
    await user.click(box);

    expect(getSearch()).toBe('');
  });

  it('fills in the date range from a preset, using today in UTC', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-02T15:00:00.000Z'));
    const { api, user, getSearch } = open();

    await user.click(await screen.findByRole('button', { name: 'Last 7 days' }));

    expect(getSearch()).toBe('?updated_from=2026-11-25&updated_to=2026-12-02');
    await waitFor(() => expect(lastQuery(api)).toBe('updated_from=2026-11-25&updated_to=2026-12-02'));
    expect(screen.getByLabelText('Updated from')).toHaveValue('2026-11-25');
    expect(screen.getByLabelText('Updated to')).toHaveValue('2026-12-02');
  });

  it('accepts a hand-picked date', async () => {
    const { api, getSearch } = open();

    fireEvent.change(await screen.findByLabelText('Updated from'), { target: { value: '2026-11-01' } });

    expect(getSearch()).toBe('?updated_from=2026-11-01');
    await waitFor(() => expect(lastQuery(api)).toBe('updated_from=2026-11-01'));
  });

  it('brings archived issues back with "Show archived"', async () => {
    const { api, user, getSearch } = open();
    await screen.findByRole('button', { name: 'Dark mode' });
    expect(visibleTitles()).not.toContain('Old idea');

    await user.click(screen.getByRole('checkbox', { name: 'Show archived' }));

    expect(getSearch()).toBe('?include_archived=true');
    await waitFor(() => expect(lastQuery(api)).toBe('include_archived=true'));
    expect(await screen.findByRole('button', { name: 'Old idea' })).toBeInTheDocument();
    expect(await screen.findByText('5 of 5 issues')).toBeInTheDocument();
  });
});

describe('filters in the URL', () => {
  it('restores every control from the address, and asks the server once with those filters', async () => {
    const { api } = open('/issues?status=NEW,PLANNED&priority=UNSET&updated_from=2026-11-01&include_archived=true');

    expect(await screen.findByRole('checkbox', { name: /^New/ })).toBeChecked();
    expect(statusGroup().getByRole('checkbox', { name: /^Planned/ })).toBeChecked();
    expect(statusGroup().getByRole('checkbox', { name: /^Shipped/ })).not.toBeChecked();
    expect(priorityGroup().getByRole('checkbox', { name: 'Unset' })).toBeChecked();
    expect(screen.getByLabelText('Updated from')).toHaveValue('2026-11-01');
    expect(screen.getByRole('checkbox', { name: 'Show archived' })).toBeChecked();
    expect(api.callsTo('GET', '/api/issues')[0]!.search).toBe(
      'status=NEW,PLANNED&priority=UNSET&updated_from=2026-11-01&include_archived=true',
    );
  });

  it('ignores bad values in the address instead of breaking', async () => {
    const { api } = open('/issues?status=BOGUS&priority=URGENT&updated_from=soon');

    expect(await screen.findByRole('button', { name: 'Dark mode' })).toBeInTheDocument();
    expect(api.callsTo('GET', '/api/issues')[0]!.search).toBe('');
  });

  it('has a Clear filters button that is off until a filter is set, then resets everything', async () => {
    const { user, getSearch } = open('/issues?status=NEW&include_archived=true');
    const clear = await screen.findByRole('button', { name: 'Clear filters' });
    expect(clear).toBeEnabled();

    await user.click(clear);

    expect(getSearch()).toBe('');
    expect(screen.getByRole('checkbox', { name: /^New/ })).not.toBeChecked();
    expect(screen.getByRole('checkbox', { name: 'Show archived' })).not.toBeChecked();
    expect(clear).toBeDisabled();
  });
});
