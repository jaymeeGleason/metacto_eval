import type { Express } from 'express';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { USER_ID_HEADER } from '../constants.js';

export interface TestServer {
  baseUrl: string;
  close: () => Promise<void>;
}

// Port 0 lets the OS pick a free port, so tests never collide with a running dev server.
export const startServer = async (app: Express): Promise<TestServer> => {
  const server: Server = await new Promise((resolve) => {
    const listening = app.listen(0, () => resolve(listening));
  });
  const { port } = server.address() as AddressInfo;
  return {
    baseUrl: `http://127.0.0.1:${port}`,
    close: () => new Promise<void>((resolve) => server.close(() => resolve())),
  };
};

export interface ApiResponse {
  status: number;
  // Parsed JSON body (any shape: tests assert on what they care about).
  body: any; // eslint-disable-line @typescript-eslint/no-explicit-any
}

export interface RequestOptions {
  method?: string;
  body?: unknown;
  // Sends the fake-login header for this user id.
  userId?: number | string;
  // Sends a raw string body, to test malformed JSON.
  rawBody?: string;
}

export const request = async (
  baseUrl: string,
  path: string,
  { method = 'GET', body, userId, rawBody }: RequestOptions = {},
): Promise<ApiResponse> => {
  const headers: Record<string, string> = {};
  if (body !== undefined || rawBody !== undefined) headers['content-type'] = 'application/json';
  if (userId !== undefined) headers[USER_ID_HEADER] = String(userId);

  const res = await fetch(`${baseUrl}${path}`, {
    method,
    headers,
    body: rawBody ?? (body === undefined ? undefined : JSON.stringify(body)),
  });
  return { status: res.status, body: await res.json() };
};
