import { defineConfig } from 'vitest/config';
import swc from 'unplugin-swc';

export default defineConfig({
  plugins: [
    swc.vite({
      jsc: {
        parser: {
          syntax: 'typescript',
          decorators: true,
        },
        transform: {
          decoratorMetadata: true,
          legacyDecorator: true,
        },
        target: 'es2021',
      },
    }),
  ],
  test: {
    globals: true,
    environment: 'node',
    // Default `test` runs unit specs only; integration specs require Docker
    // (testcontainers for RabbitMQ + Redis) and are exercised through the
    // dedicated `test:integration` script (see package.json).
    include: ['test/unit/**/*.spec.ts'],
    testTimeout: 30_000,
  },
});
