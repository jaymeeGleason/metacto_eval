import { USER_ID_HEADER } from '@feedback/shared';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiError, apiRequest } from './http';

const stubFetch = (response: Response) => {
  const fetchMock = vi.fn().mockResolvedValue(response);
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
};

const jsonResponse = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

const sentHeaders = (fetchMock: ReturnType<typeof vi.fn>) => new Headers(fetchMock.mock.calls[0]![1].headers);

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('apiRequest', () => {
  it('returns the parsed JSON body', async () => {
    stubFetch(jsonResponse(200, { hello: 'world' }));

    expect(await apiRequest('/api/thing')).toEqual({ hello: 'world' });
  });

  it('defaults to GET', async () => {
    const fetchMock = stubFetch(jsonResponse(200, {}));

    await apiRequest('/api/thing');

    expect(fetchMock.mock.calls[0]![0]).toBe('/api/thing');
    expect(fetchMock.mock.calls[0]![1].method ?? 'GET').toBe('GET');
  });

  it('sends the user id header only when someone is logged in', async () => {
    const loggedIn = stubFetch(jsonResponse(200, {}));
    await apiRequest('/api/thing', { userId: 7 });
    expect(sentHeaders(loggedIn).get(USER_ID_HEADER)).toBe('7');

    const anonymous = stubFetch(jsonResponse(200, {}));
    await apiRequest('/api/thing', { userId: null });
    expect(sentHeaders(anonymous).has(USER_ID_HEADER)).toBe(false);

    const unspecified = stubFetch(jsonResponse(200, {}));
    await apiRequest('/api/thing');
    expect(sentHeaders(unspecified).has(USER_ID_HEADER)).toBe(false);
  });

  it('sends a body as JSON with the right content type', async () => {
    const fetchMock = stubFetch(jsonResponse(201, {}));

    await apiRequest('/api/thing', { method: 'POST', body: { title: 'Hi' } });

    const init = fetchMock.mock.calls[0]![1];
    expect(init.method).toBe('POST');
    expect(init.body).toBe(JSON.stringify({ title: 'Hi' }));
    expect(sentHeaders(fetchMock).get('Content-Type')).toBe('application/json');
  });

  it('hands the abort signal to fetch', async () => {
    const fetchMock = stubFetch(jsonResponse(200, {}));
    const controller = new AbortController();

    await apiRequest('/api/thing', { signal: controller.signal });

    expect(fetchMock.mock.calls[0]![1].signal).toBe(controller.signal);
  });

  it("turns the server's error body into an ApiError with its message, status and code", async () => {
    stubFetch(jsonResponse(404, { error: { code: 'NOT_FOUND', message: 'Issue 9 not found' } }));

    const error = await apiRequest('/api/issues/9').catch((caught: unknown) => caught);

    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({ message: 'Issue 9 not found', status: 404, code: 'NOT_FOUND' });
  });

  it('adds the validation details to the message, since the server puts the useful part there', async () => {
    stubFetch(
      jsonResponse(400, {
        error: {
          code: 'VALIDATION',
          message: 'Invalid request',
          details: [{ path: 'updated_from', message: 'updated_from must be on or before updated_to' }],
        },
      }),
    );

    const error = await apiRequest('/api/issues').catch((caught: unknown) => caught);

    expect(error).toMatchObject({
      message: 'Invalid request: updated_from must be on or before updated_to',
      status: 400,
      code: 'VALIDATION',
    });
  });

  it('joins several validation details', async () => {
    stubFetch(
      jsonResponse(400, {
        error: {
          code: 'VALIDATION',
          message: 'Invalid request',
          details: [
            { path: 'title', message: 'Too small' },
            { path: 'description', message: 'Too small' },
          ],
        },
      }),
    );

    const error = await apiRequest('/api/feedback').catch((caught: unknown) => caught);

    expect(error).toMatchObject({ message: 'Invalid request: Too small; Too small' });
  });

  it('keeps the plain message when the details list is empty', async () => {
    stubFetch(jsonResponse(400, { error: { code: 'VALIDATION', message: 'Invalid request', details: [] } }));

    const error = await apiRequest('/api/thing').catch((caught: unknown) => caught);

    expect(error).toMatchObject({ message: 'Invalid request' });
  });

  it('falls back to a generic message when the error body is not the API format', async () => {
    stubFetch(new Response('<html>Bad gateway</html>', { status: 502 }));

    const error = await apiRequest('/api/thing').catch((caught: unknown) => caught);

    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({ message: 'Request failed (502)', status: 502 });
  });

  it('lets a network failure through unchanged', async () => {
    const networkError = new TypeError('Failed to fetch');
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(networkError));

    await expect(apiRequest('/api/thing')).rejects.toBe(networkError);
  });
});
