import { USER_ID_HEADER } from '@feedback/shared';
import type { ApiErrorBody } from '@feedback/shared';

// An error the server answered with (as opposed to a network failure, which stays a plain TypeError).
export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly code?: string,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

export interface RequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'DELETE' | 'PATCH';
  body?: unknown;
  // The fake-login user. Left out for an anonymous visitor.
  userId?: number | null;
  signal?: AbortSignal;
}

// Validation errors say only "Invalid request" in `message`; the useful part (which field, what is wrong)
// is in `details`, so it is appended to give the person something they can act on.
const describeError = (error: Partial<ApiErrorBody['error']>, status: number): string => {
  if (typeof error.message !== 'string') return `Request failed (${status})`;
  const reasons = (error.details ?? []).map((detail) => detail.message);
  return reasons.length > 0 ? `${error.message}: ${reasons.join('; ')}` : error.message;
};

// Reads the server's { error: { code, message, details? } } body; anything else (a proxy's HTML page, say)
// gets a generic message.
const toApiError = async (response: Response): Promise<ApiError> => {
  const body = (await response.json().catch(() => null)) as Partial<ApiErrorBody> | null;
  const error: Partial<ApiErrorBody['error']> = body?.error ?? {};
  return new ApiError(describeError(error, response.status), response.status, error.code);
};

export const apiRequest = async <T>(
  path: string,
  { method = 'GET', body, userId, signal }: RequestOptions = {},
): Promise<T> => {
  const headers: Record<string, string> = {};
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (userId !== undefined && userId !== null) headers[USER_ID_HEADER] = String(userId);

  const response = await fetch(path, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
    signal,
  });
  if (!response.ok) throw await toApiError(response);
  return (await response.json()) as T;
};
