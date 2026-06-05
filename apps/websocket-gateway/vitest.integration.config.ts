import { defineConfig } from 'vitest/config';
import swc from 'unplugin-swc';

// Vitest config for the docker-backed integration suite. Run via
// `pnpm test:integration`; requires a working container runtime
// (Docker / Podman / Colima) on the host.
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
    include: ['test/integration/**/*.spec.ts'],
    testTimeout: 120_000,
    hookTimeout: 120_000,
  },
});
