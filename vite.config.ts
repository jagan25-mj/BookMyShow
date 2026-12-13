import { defineConfig } from 'vite';
import { stadiumDataPlugin } from './plugins/stadiumDataPlugin.ts';

export default defineConfig({
  plugins: [stadiumDataPlugin()],
  server: { port: 5173 },
  build: { target: 'es2022', chunkSizeWarningLimit: 900 },
  // The engine's unit tests only. web/tests are node --test files run against a real database
  // (see web/README.md), and web/ has its own dependencies, so Vitest must not pick them up.
  test: { include: ['tests/**/*.test.ts'] },
});
