import { afterEach, describe, expect, it, vi } from 'vitest';
import { API_ROUTES } from '@feedback/shared';
import { fetchHealth } from './health';

const stubFetch = (response: Partial<Response>) => {
  const fetchMock = vi.fn().mockResolvedValue(response);
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
};

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('fetchHealth', () => {
  it('returns the parsed body on success', async () => {
    const body = { status: 'ok', aiMode: 'mock', database: 'ok' };
    stubFetch({ ok: true, json: async () => body });

    expect(await fetchHealth()).toEqual(body);
  });

  it('calls the shared health route and hands the abort signal to fetch', async () => {
    const fetchMock = stubFetch({ ok: true, json: async () => ({}) });
    const controller = new AbortController();

    await fetchHealth(controller.signal);

    expect(fetchMock).toHaveBeenCalledWith(API_ROUTES.HEALTH, { signal: controller.signal });
  });

  it('throws on a non-OK response, so the caller can retry', async () => {
    stubFetch({ ok: false, status: 503 });

    await expect(fetchHealth()).rejects.toThrow('503');
  });
});
