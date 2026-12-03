import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

// The API runs on 3001 in dev; proxying /api avoids CORS setup.
export default defineConfig({
  plugins: [react()],
  server: {
    proxy: {
      '/api': 'http://localhost:3001',
    },
  },
  test: {
    // Screens are tested in a simulated browser against a fake API (src/test/fakeApi.ts).
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
  },
});
