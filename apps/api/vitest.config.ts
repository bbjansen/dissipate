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
      // Default unplugin-swc exclude is `/node_modules/`. Workspace packages
      // (@dissipate/*) are symlinked under node_modules, so SWC ignores their
      // `.ts` sources and Vite's rollup parser then chokes on TS-only syntax
      // (e.g. `as const`, decorators). Permit SWC to transform our workspace
      // libs while keeping third-party node_modules excluded.
      // Cast through unknown because the unplugin-swc public type names
      // `exclude` as `string | (string & RegExp)`; in practice the rollup
      // filter underneath accepts a single RegExp or array of RegExps. The
      // runtime accepts what we pass; the type narrowing is incorrect.
      exclude: /node_modules\/(?!@dissipate)/ as unknown as string,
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
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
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
