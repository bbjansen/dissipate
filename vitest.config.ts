// vitest.config.ts
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    globals: true,
    environment: 'node',
    include: ['src/**/*.test.ts'],
    testTimeout: 30_000,
    hookTimeout: 30_000,
    // Integration tests require a running database — run sequentially to avoid
    // connection pool exhaustion during CI.
    pool: 'forks',
    poolOptions: {
      forks: { singleFork: true },
    },
  },
});
