import { defineConfig } from 'vite';
import { stadiumDataPlugin } from './plugins/stadiumDataPlugin.ts';

/**
 * Builds the embeddable viewer (src/embed/viewer.ts) for the booking site: an ES module, its CSS
 * and every venue's stadium.json, into web/public/engine. Run with `npm run build:embed`.
 */
export default defineConfig({
  plugins: [stadiumDataPlugin()],
  publicDir: false,
  build: {
    outDir: 'web/public/engine',
    emptyOutDir: true,
    target: 'es2022',
    chunkSizeWarningLimit: 900,
    lib: { entry: 'src/embed/viewer.ts', formats: ['es'], fileName: () => 'viewer.js', cssFileName: 'viewer' },
  },
});
