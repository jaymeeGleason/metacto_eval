import { describe, expect, it, vi } from 'vitest';
import { fetchHealth } from '../api/health';
import { retryWithBackoff } from './retry';

const FAST = { baseDelayMs: 1 };

describe('retryWithBackoff', () => {
  it('returns the first success without retrying', async () => {
    const task = vi.fn().mockResolvedValue('ok');
    const result = await retryWithBackoff(task, { attempts: 3, ...FAST, signal: new AbortController().signal });

    expect(result).toBe('ok');
    expect(task).toHaveBeenCalledTimes(1);
  });

  it('retries failures and reports each retry', async () => {
    const task = vi
      .fn()
      .mockRejectedValueOnce(new Error('boom 1'))
      .mockRejectedValueOnce(new Error('boom 2'))
      .mockResolvedValue('ok');
    const onRetry = vi.fn();

    const result = await retryWithBackoff(task, {
      attempts: 3,
      ...FAST,
      signal: new AbortController().signal,
      onRetry,
    });

    expect(result).toBe('ok');
    expect(task).toHaveBeenCalledTimes(3);
    expect(onRetry.mock.calls.map(([nextAttempt]) => nextAttempt)).toEqual([2, 3]);
  });

  it('throws the last error after the final attempt', async () => {
    const task = vi.fn().mockRejectedValue(new Error('still down'));

    await expect(
      retryWithBackoff(task, { attempts: 3, ...FAST, signal: new AbortController().signal }),
    ).rejects.toThrow('still down');
    expect(task).toHaveBeenCalledTimes(3);
  });

  it('waits longer between each attempt (exponential backoff)', async () => {
    vi.useFakeTimers();
    try {
      const task = vi.fn().mockRejectedValue(new Error('down'));
      const promise = retryWithBackoff(task, {
        attempts: 3,
        baseDelayMs: 1000,
        signal: new AbortController().signal,
      });
      const settled = promise.catch(() => undefined);

      expect(task).toHaveBeenCalledTimes(1);
      await vi.advanceTimersByTimeAsync(999);
      expect(task).toHaveBeenCalledTimes(1);
      await vi.advanceTimersByTimeAsync(1);
      expect(task).toHaveBeenCalledTimes(2);
      await vi.advanceTimersByTimeAsync(1999);
      expect(task).toHaveBeenCalledTimes(2);
      await vi.advanceTimersByTimeAsync(1);
      expect(task).toHaveBeenCalledTimes(3);
      await settled;
    } finally {
      vi.useRealTimers();
    }
  });

  it('cancels a pending wait when aborted and makes no further attempt', async () => {
    vi.useFakeTimers();
    try {
      const controller = new AbortController();
      const task = vi.fn().mockRejectedValue(new Error('down'));
      const promise = retryWithBackoff(task, { attempts: 5, baseDelayMs: 10_000, signal: controller.signal });
      const assertion = expect(promise).rejects.toBeDefined();

      await vi.advanceTimersByTimeAsync(0); // first attempt fails, now waiting 10s
      expect(task).toHaveBeenCalledTimes(1);

      controller.abort();
      await assertion;

      await vi.advanceTimersByTimeAsync(60_000);
      expect(task).toHaveBeenCalledTimes(1);
      expect(vi.getTimerCount()).toBe(0);
    } finally {
      vi.useRealTimers();
    }
  });

  it('passes the same signal to every attempt so an in-flight request can be cancelled', async () => {
    const controller = new AbortController();
    const seen: AbortSignal[] = [];
    const task = vi.fn((signal: AbortSignal) => {
      seen.push(signal);
      return new Promise<string>((_resolve, reject) => {
        signal.addEventListener('abort', () => reject(signal.reason), { once: true });
      });
    });

    const promise = retryWithBackoff(task, { attempts: 3, ...FAST, signal: controller.signal });
    const assertion = expect(promise).rejects.toBeDefined();
    controller.abort();
    await assertion;

    expect(seen).toEqual([controller.signal]);
    expect(task).toHaveBeenCalledTimes(1);
  });

  it('does not start if the signal is already aborted', async () => {
    const controller = new AbortController();
    controller.abort();
    const task = vi.fn().mockResolvedValue('ok');

    await expect(retryWithBackoff(task, { attempts: 3, ...FAST, signal: controller.signal })).rejects.toBeDefined();
    expect(task).not.toHaveBeenCalled();
  });
});

describe('fetchHealth', () => {
  it('hands the abort signal to fetch so the request itself is cancelled', async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ status: 'ok', aiMode: 'mock', database: 'ok' }) });
    vi.stubGlobal('fetch', fetchMock);
    try {
      const controller = new AbortController();
      await fetchHealth(controller.signal);

      expect(fetchMock).toHaveBeenCalledWith('/api/health', { signal: controller.signal });
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('throws on a non-OK response so the caller can retry', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false, status: 503 }));
    try {
      await expect(fetchHealth()).rejects.toThrow('status 503');
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
