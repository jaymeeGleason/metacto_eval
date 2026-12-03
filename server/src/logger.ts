type Level = 'info' | 'error';

// One JSON object per line, so logs are greppable and easy to ship later.
const write = (level: Level, message: string, fields: Record<string, unknown> = {}): void => {
  const line = JSON.stringify({ time: new Date().toISOString(), level, message, ...fields });
  const stream = level === 'error' ? process.stderr : process.stdout;
  stream.write(`${line}\n`);
};

export const logger = {
  info: (message: string, fields?: Record<string, unknown>) => write('info', message, fields),
  error: (message: string, fields?: Record<string, unknown>) => write('error', message, fields),
};
