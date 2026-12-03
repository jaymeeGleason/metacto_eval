import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import { afterEach, describe, expect, it } from 'vitest';
import { createApp } from './app.js';
import { loadConfig } from './config.js';
import { API_ROUTES, HTTP_STATUS } from './constants.js';
import type { Db } from './db/pool.js';

let server: Server | undefined;

const healthyDb: Db = { query: async () => ({}) };
const downDb: Db = {
  query: async () => {
    throw new Error('connection refused');
  },
};

// Port 0 lets the OS pick a free port, so tests never collide with a running dev server.
const startApp = async (env: NodeJS.ProcessEnv = {}, db: Db = healthyDb): Promise<string> => {
  const app = createApp(loadConfig(env), { db });
  await new Promise<void>((resolve) => {
    server = app.listen(0, () => resolve());
  });
  const { port } = server!.address() as AddressInfo;
  return `http://127.0.0.1:${port}`;
};

afterEach(async () => {
  await new Promise<void>((resolve) => (server ? server.close(() => resolve()) : resolve()));
  server = undefined;
});

describe('GET /api/health', () => {
  it('reports ok, mock AI mode, and a reachable database by default', async () => {
    const baseUrl = await startApp();
    const res = await fetch(`${baseUrl}${API_ROUTES.HEALTH}`);

    expect(res.status).toBe(HTTP_STATUS.OK);
    expect(await res.json()).toEqual({ status: 'ok', aiMode: 'mock', database: 'ok' });
  });

  it('reflects the configured AI mode', async () => {
    const baseUrl = await startApp({ AI_MODE: 'anthropic' });
    const res = await fetch(`${baseUrl}${API_ROUTES.HEALTH}`);

    expect(await res.json()).toMatchObject({ aiMode: 'anthropic' });
  });

  it('returns 503 and "degraded" when the database is unreachable', async () => {
    const baseUrl = await startApp({}, downDb);
    const res = await fetch(`${baseUrl}${API_ROUTES.HEALTH}`);

    expect(res.status).toBe(HTTP_STATUS.SERVICE_UNAVAILABLE);
    expect(await res.json()).toEqual({ status: 'degraded', aiMode: 'mock', database: 'unreachable' });
  });
});

describe('error handling', () => {
  it('returns a JSON 404 for unknown routes', async () => {
    const baseUrl = await startApp();
    const res = await fetch(`${baseUrl}/api/nope`);

    expect(res.status).toBe(HTTP_STATUS.NOT_FOUND);
    expect(await res.json()).toMatchObject({ error: { code: 'NOT_FOUND' } });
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
