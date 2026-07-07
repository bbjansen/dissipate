import { configDefaults, defineConfig } from 'vitest/config';

/**
 * Root Vitest config — only applies when vitest is invoked from the repo
 * root (e.g. the CI "Privacy Invariant Verification" job). Per-package
 * suites run via `pnpm -r test` and keep their own configs.
 *
 * The extra excludes stop root-level runs from discovering stale copies of
 * spec files inside `.claude/worktrees/` (agent scratch worktrees), which
 * otherwise matched path filters and failed the suite locally even though
 * they don't exist in CI's clean checkout.
 */
export default defineConfig({
  test: {
    exclude: [...configDefaults.exclude, '**/.claude/**', '**/worktrees/**'],
  },
});
