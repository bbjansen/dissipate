import { defineConfig } from 'vite';
import { crx } from '@crxjs/vite-plugin';
import manifest from './manifest.json';

export default defineConfig({
  plugins: [crx({ manifest })],
  build: {
    target: 'es2022',
    rollupOptions: {
      input: {
        'pipeline-worker': 'src/workers/pipeline.worker.ts',
      },
    },
  },
  worker: { format: 'es' },
  optimizeDeps: { exclude: ['wa-sqlite'] },
});
