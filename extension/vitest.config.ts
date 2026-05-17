import { defineConfig } from 'vitest/config';
import path from 'path';

export default defineConfig({
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['tests/setup.ts'],
    environmentOptions: {
      jsdom: {
        resources: 'usable',
      },
    },
  },
  resolve: {
    alias: {
      // wa-sqlite WASM is loaded via fetch in the browser; in Node/JSDOM we
      // need to intercept the fetch for WASM files. We handle this in setup.ts.
    },
  },
});
