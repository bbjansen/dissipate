import { defineConfig } from 'vitest/config';
import swc from 'unplugin-swc';
import { resolve } from 'path';

export default defineConfig({
  resolve: {
    alias: {
      amqplib: resolve(__dirname, 'node_modules/amqplib'),
    },
  },
  plugins: [
    swc.vite({
      module: { type: 'es6' },
      jsc: {
        parser: {
          syntax: 'typescript',
          decorators: true,
        },
        transform: {
          decoratorMetadata: true,
          legacyDecorator: true,
        },
      },
    }) as any,
  ],
  test: {
    globals: true,
    environment: 'node',
    root: resolve(__dirname),
    include: ['test/**/*.spec.ts', 'test/**/*.e2e-spec.ts'],
    testTimeout: 30_000,
    hookTimeout: 30_000,
    deps: {
      inline: ['@nestjs/jwt'],
    },
  },
});
