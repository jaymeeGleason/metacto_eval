import { afterAll, beforeAll, beforeEach } from 'vitest';
import { createApp } from '../app.js';
import { loadConfig } from '../config.js';
import type { Db } from '../db/pool.js';
import { createMockTicketProvider } from '../tickets/mockTicketProvider.js';
import { createFreshTestPool } from './db.js';
import { truncateAll } from './fixtures.js';
import { request, startServer } from './http.js';
import type { ApiResponse, RequestOptions, TestServer } from './http.js';

export interface TestApi {
  // The in-memory database behind the app, for arranging data and checking results directly.
  readonly pool: Db;
  request: (path: string, options?: RequestOptions) => Promise<ApiResponse>;
}

// Call inside a describe(). Gives the tests a real app on a fresh in-memory database, emptied before
// each test, so every API test file sets up the same way.
export const useTestApi = (): TestApi => {
  const state = {} as { pool: Db; server: TestServer };

  beforeAll(async () => {
    state.pool = await createFreshTestPool();
    state.server = await startServer(
      createApp(loadConfig({}), { db: state.pool, tickets: createMockTicketProvider() }),
    );
  });

  afterAll(async () => {
    await state.server.close();
    await state.pool.end();
  });

  beforeEach(async () => {
    await truncateAll(state.pool);
  });

  return {
    get pool() {
      return state.pool;
    },
    request: (path, options) => request(state.server.baseUrl, path, options),
  };
};
