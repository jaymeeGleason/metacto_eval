import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

// The API runs on 3001 in dev; proxying /api avoids CORS setup.
export default defineConfig({
  plugins: [react()],
  server: {
    proxy: {
      '/api': 'http://localhost:3001',
    },
  },
});
