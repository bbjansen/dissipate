import { defineConfig } from 'vitest/config';
import { resolve } from 'path';
import swc from 'unplugin-swc';

export default defineConfig({
  resolve: {
    alias: {
      amqplib: resolve(__dirname, 'node_modules/amqplib'),
    },
  },
  plugins: [
    // The analysis-pipeline imports `@dissipate/persistence` entities, which
    // are declared with TypeORM legacy decorators (e.g. @PrimaryGeneratedColumn,
    // @Column). esbuild — vitest's default TS transformer — does not emit the
    // `design:type` metadata those decorators need at runtime; SWC does when
    // `decoratorMetadata: true` is set. Without this plugin, importing
    // analysis-pipeline.module.ts (via DatabaseModule → ENTITIES) fails with
    // "Cannot read properties of undefined (reading 'constructor')".
    //
    // Mirror apps/api/vitest.config.ts: include @dissipate workspace packages
    // in the SWC transform so their decorators also receive emitted metadata.
    swc.vite({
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
    include: ['test/**/*.spec.ts'],
    exclude: ['test/integration/**'],
    setupFiles: ['./vitest.setup.ts'],
  },
});
