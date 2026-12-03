import { z } from 'zod';
import { AI_MODES, DEFAULT_AI_MODE, DEFAULT_DATABASE_URL, DEFAULT_PORT } from './constants.js';
import type { AiMode } from './constants.js';

const envSchema = z.object({
  PORT: z.coerce.number().int().positive().default(DEFAULT_PORT),
  AI_MODE: z.enum(AI_MODES).default(DEFAULT_AI_MODE),
  DATABASE_URL: z.string().min(1).default(DEFAULT_DATABASE_URL),
});

export type Config = {
  port: number;
  aiMode: AiMode;
  databaseUrl: string;
};

// The only place that reads process.env; fails fast at startup on bad values.
export const loadConfig = (env: NodeJS.ProcessEnv = process.env): Config => {
  const parsed = envSchema.parse(env);
  return { port: parsed.PORT, aiMode: parsed.AI_MODE, databaseUrl: parsed.DATABASE_URL };
};
