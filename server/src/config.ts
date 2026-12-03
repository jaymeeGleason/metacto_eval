import { z } from 'zod';
import { AI_MODES, DEFAULT_AI_MODE, DEFAULT_PORT } from './constants.js';
import type { AiMode } from './constants.js';

const envSchema = z.object({
  PORT: z.coerce.number().int().positive().default(DEFAULT_PORT),
  AI_MODE: z.enum(AI_MODES).default(DEFAULT_AI_MODE),
});

export type Config = {
  port: number;
  aiMode: AiMode;
};

// The only place that reads process.env; fails fast at startup on bad values.
export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const parsed = envSchema.parse(env);
  return { port: parsed.PORT, aiMode: parsed.AI_MODE };
}
