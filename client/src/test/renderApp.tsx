import { QueryClient } from '@tanstack/react-query';
import { render } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useEffect } from 'react';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { vi } from 'vitest';
import { App } from '../App';
import { Providers } from '../providers';
import { createFakeApi } from './fakeApi';
import type { FakeApi, FakeApiData } from './fakeApi';

interface RenderOptions {
  // Where the app starts, including any query string, e.g. "/issues?status=NEW".
  route?: string;
  data?: Partial<FakeApiData>;
  // A pre-built fake, for tests that need to set failures before the first request.
  api?: FakeApi;
}

// Reports the router's current query string, so tests can check what the app wrote to the URL.
const locationProbe = { search: '' };
const LocationProbe = () => {
  const { search } = useLocation();
  useEffect(() => {
    locationProbe.search = search;
  }, [search]);
  return null;
};

// Renders the whole app, routing and data providers included, against a fake API.
export const renderApp = ({ route = '/issues', data, api: given }: RenderOptions = {}) => {
  const api = given ?? createFakeApi(data);
  vi.stubGlobal('fetch', api.fetch);
  // No retries and no sharing between tests, so a failed request shows up immediately.
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });

  render(
    <MemoryRouter initialEntries={[route]}>
      <Providers queryClient={queryClient}>
        <App />
        <LocationProbe />
      </Providers>
    </MemoryRouter>,
  );

  return { api, user: userEvent.setup(), getSearch: () => locationProbe.search };
};
