import { defineConfig } from 'vitest/config';

// Each DB test file boots its own in-memory Postgres (PGlite) in a beforeAll. Several starting in
// parallel on a cold machine can pass vitest's 10s default, so give the hooks more room.
export default defineConfig({
  test: { hookTimeout: 30_000 },
});
