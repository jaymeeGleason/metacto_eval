import { afterEach, describe, expect, it } from 'vitest';
import { createApp } from './app.js';
import { loadConfig } from './config.js';
import { API_ROUTES, HTTP_STATUS } from './constants.js';
import type { Db } from './db/pool.js';
import { request, startServer } from './test/http.js';
import { createMockTicketProvider } from './tickets/mockTicketProvider.js';
import type { TestServer } from './test/http.js';

// Fakes with just enough of the pool for the health check, so these tests need no database.
const healthyDb = { query: async () => ({ rows: [] }) } as unknown as Db;
const downDb = {
  query: async () => {
    throw new Error('connection refused');
  },
} as unknown as Db;

let server: TestServer | undefined;

const startApp = async (env: NodeJS.ProcessEnv = {}, db: Db = healthyDb): Promise<string> => {
  server = await startServer(createApp(loadConfig(env), { db, tickets: createMockTicketProvider() }));
  return server.baseUrl;
};

afterEach(async () => {
  await server?.close();
  server = undefined;
});

describe('GET /api/health', () => {
  it('reports ok, mock AI mode, and a reachable database by default', async () => {
    const { status, body } = await request(await startApp(), API_ROUTES.HEALTH);

    expect(status).toBe(HTTP_STATUS.OK);
    expect(body).toEqual({ status: 'ok', aiMode: 'mock', database: 'ok' });
  });

  it('reflects the configured AI mode', async () => {
    const { body } = await request(await startApp({ AI_MODE: 'anthropic' }), API_ROUTES.HEALTH);

    expect(body).toMatchObject({ aiMode: 'anthropic' });
  });

  it('returns 503 and "degraded" when the database is unreachable', async () => {
    const { status, body } = await request(await startApp({}, downDb), API_ROUTES.HEALTH);

    expect(status).toBe(HTTP_STATUS.SERVICE_UNAVAILABLE);
    expect(body).toEqual({ status: 'degraded', aiMode: 'mock', database: 'unreachable' });
  });

  it('still reports health when X-User-Id is bogus, so a bad header cannot hide an outage', async () => {
    const { status } = await request(await startApp(), API_ROUTES.HEALTH, { userId: 'garbage' });

    expect(status).toBe(HTTP_STATUS.OK);
  });
});

describe('error handling', () => {
  it('returns a JSON 404 for unknown routes', async () => {
    const { status, body } = await request(await startApp(), '/api/nope');

    expect(status).toBe(HTTP_STATUS.NOT_FOUND);
    expect(body).toMatchObject({ error: { code: 'NOT_FOUND' } });
  });

  it('returns 400, not 500, for a malformed JSON body', async () => {
    const { status, body } = await request(await startApp(), API_ROUTES.FEEDBACK, {
      method: 'POST',
      rawBody: '{ not json',
    });

    expect(status).toBe(HTTP_STATUS.BAD_REQUEST);
    expect(body).toMatchObject({ error: { code: 'VALIDATION_ERROR' } });
  });
});

describe('loadConfig', () => {
  it('rejects an invalid AI mode', () => {
    expect(() => loadConfig({ AI_MODE: 'banana' })).toThrow();
  });

  it('defaults the database URL to the docker-compose Postgres on port 5433', () => {
    expect(loadConfig({}).databaseUrl).toBe('postgres://feedback:feedback@localhost:5433/feedback');
  });
});
