export interface RetryOptions {
  attempts: number;
  baseDelayMs: number;
  signal: AbortSignal;
  // Called before waiting for the next attempt (nextAttempt is 1-based).
  onRetry?: (nextAttempt: number, error: unknown) => void;
}

// Resolves after `ms`, or rejects right away if the signal aborts, so cancelling
// never leaves a pending timer behind.
const sleep = (ms: number, signal: AbortSignal): Promise<void> =>
  new Promise((resolve, reject) => {
    const onAbort = () => {
      clearTimeout(timer);
      reject(signal.reason);
    };
    const timer = setTimeout(() => {
      signal.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    signal.addEventListener('abort', onAbort, { once: true });
  });

// Runs `task`, retrying failures with exponential backoff (base, 2x base, 4x base...).
// The same signal is handed to every attempt, so aborting cancels the in-flight request
// and any pending wait. After an abort the promise rejects and no further attempt starts.
export const retryWithBackoff = async <T>(
  task: (signal: AbortSignal) => Promise<T>,
  { attempts, baseDelayMs, signal, onRetry }: RetryOptions,
): Promise<T> => {
  for (let attempt = 1; ; attempt++) {
    signal.throwIfAborted();
    try {
      return await task(signal);
    } catch (error) {
      if (signal.aborted || attempt >= attempts) throw error;
      onRetry?.(attempt + 1, error);
      await sleep(baseDelayMs * 2 ** (attempt - 1), signal);
    }
  }
};
