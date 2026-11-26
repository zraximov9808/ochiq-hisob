/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  base: './',
  // visit statistics are only collected on the Vercel site, where the collector lives
  define: { __VERCEL__: JSON.stringify(process.env.VERCEL === '1') },
  plugins: [react()],
  build: { chunkSizeWarningLimit: 1100 },
  test: { environment: 'node', include: ['src/**/*.test.ts', 'samples/**/*.test.ts'] },
});
