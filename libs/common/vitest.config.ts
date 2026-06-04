// libs/common/vitest.config.ts
import { defineConfig } from 'vitest/config';

// NestJS source under test (cache.module / cache.service / DTOs) uses legacy
// TypeScript decorators with emitted metadata. esbuild's TS pass-through reads
// experimentalDecorators+emitDecoratorMetadata from a raw tsconfig blob, but
// the typings only formally declare a subset of compilerOptions — cast the
// blob to keep both vitest (runtime) and tsc (typecheck) happy.
const tsconfigRaw = {
  compilerOptions: {
    experimentalDecorators: true,
    emitDecoratorMetadata: true,
    target: 'es2022',
  },
} as const;

export default defineConfig({
  esbuild: {
    target: 'es2022',
    tsconfigRaw: tsconfigRaw as unknown as string,
  },
  test: {
    globals: true,
    environment: 'node',
    include: ['src/**/*.spec.ts'],
    setupFiles: ['./vitest.setup.ts'],
    testTimeout: 30_000,
    hookTimeout: 30_000,
  },
});
