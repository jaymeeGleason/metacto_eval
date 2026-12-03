import { screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { CURRENT_USER_STORAGE_KEY, MOCK_AI_LABEL } from '../constants';
import { makeIssue, makeUser } from '../test/fakeApi';
import { renderApp } from '../test/renderApp';
import { readStoredUserId } from '../utils/storedUser';

const USERS = [makeUser({ id: 1, name: 'Pat PM', role: 'admin' }), makeUser({ id: 2, name: 'Uma User' })];

const findPicker = () => screen.findByRole('combobox', { name: 'Logged in as' });

// The last GET /api/issues call, i.e. the request the screen is currently showing.
const lastIssuesCall = (api: ReturnType<typeof renderApp>['api']) => api.callsTo('GET', '/api/issues').at(-1);

describe('navigation', () => {
  it('opens the Issues page at the root address', async () => {
    renderApp({ route: '/', data: { users: USERS } });

    expect(await screen.findByRole('heading', { name: 'Issues' })).toBeInTheDocument();
  });

  it('links between the Submit and Issues pages', async () => {
    const { user } = renderApp({ route: '/issues', data: { users: USERS } });

    await user.click(await screen.findByRole('link', { name: 'Submit' }));
    expect(await screen.findByRole('heading', { name: 'Submit feedback' })).toBeInTheDocument();

    await user.click(screen.getByRole('link', { name: 'Issues' }));
    expect(await screen.findByRole('heading', { name: 'Issues' })).toBeInTheDocument();
  });

  it('labels the app as running on mock AI', async () => {
    renderApp({ data: { users: USERS, aiMode: 'mock' } });

    expect(await screen.findByText(MOCK_AI_LABEL)).toBeInTheDocument();
  });
});

describe('fake login', () => {
  it('lists an anonymous option and every user, marking PMs', async () => {
    renderApp({ data: { users: USERS } });

    await screen.findByRole('option', { name: 'Uma User' });
    const options = within(await findPicker()).getAllByRole('option');

    expect(options.map((option) => option.textContent)).toEqual(['Anonymous visitor', 'Pat PM (PM)', 'Uma User']);
  });

  it('starts as an anonymous visitor, sending no user header', async () => {
    const { api } = renderApp({ data: { users: USERS, issues: [makeIssue({ id: 1 })] } });

    expect(await findPicker()).toHaveDisplayValue('Anonymous visitor');
    await screen.findByRole('button', { name: 'Issue 1' });
    expect(lastIssuesCall(api)?.userId).toBeNull();
  });

  it('switches who the app acts as, and remembers it', async () => {
    const { api, user } = renderApp({ data: { users: USERS, issues: [makeIssue({ id: 1 })] } });
    await screen.findByRole('option', { name: 'Uma User' });

    await user.selectOptions(await findPicker(), 'Uma User');

    expect(await findPicker()).toHaveDisplayValue('Uma User');
    await waitFor(() => expect(lastIssuesCall(api)?.userId).toBe('2'));
    expect(readStoredUserId()).toBe(2);
  });

  it('goes back to anonymous when you pick the anonymous option', async () => {
    localStorage.setItem(CURRENT_USER_STORAGE_KEY, '2');
    const { api, user } = renderApp({ data: { users: USERS, issues: [makeIssue({ id: 1 })] } });
    await waitFor(async () => expect(await findPicker()).toHaveDisplayValue('Uma User'));

    await user.selectOptions(await findPicker(), 'Anonymous visitor');

    await waitFor(() => expect(lastIssuesCall(api)?.userId).toBeNull());
    expect(readStoredUserId()).toBeNull();
  });

  it('restores the remembered user after a reload', async () => {
    localStorage.setItem(CURRENT_USER_STORAGE_KEY, '2');
    const { api } = renderApp({ data: { users: USERS, issues: [makeIssue({ id: 1 })] } });

    await waitFor(async () => expect(await findPicker()).toHaveDisplayValue('Uma User'));
    await waitFor(() => expect(lastIssuesCall(api)?.userId).toBe('2'));
  });

  it('forgets a remembered user that no longer exists', async () => {
    localStorage.setItem(CURRENT_USER_STORAGE_KEY, '999');
    renderApp({ data: { users: USERS } });

    await screen.findByRole('option', { name: 'Uma User' });
    expect(await findPicker()).toHaveDisplayValue('Anonymous visitor');
    await waitFor(() => expect(localStorage.getItem(CURRENT_USER_STORAGE_KEY)).toBeNull());
  });
});
