// Root ESLint flat config for the dissipate monorepo.
//
// Single source of truth for all TS/TSX workspaces. Workspace-specific
// concerns are expressed as `files:` overrides below rather than per-package
// configs. See docs/superpowers/specs/2026-06-04-toolchain-hardening-design.md
// for the design.
//
// Plugins:
//   - @eslint/js                — JS recommended baseline
//   - typescript-eslint         — TS rules (umbrella package)
//   - eslint-plugin-react       — dashboard React rules
//   - eslint-plugin-react-hooks — hooks rules for dashboard
//   - eslint-plugin-jsx-a11y    — accessibility for dashboard JSX
//   - eslint-plugin-unicorn     — filename-case enforcement for dashboard
//   - @next/eslint-plugin-next  — Next.js App Router rules (dashboard only)

import js from '@eslint/js';
import tseslint from 'typescript-eslint';
import reactPlugin from 'eslint-plugin-react';
import reactHooksPlugin from 'eslint-plugin-react-hooks';
import jsxA11yPlugin from 'eslint-plugin-jsx-a11y';
import unicornPlugin from 'eslint-plugin-unicorn';
import nextPlugin from '@next/eslint-plugin-next';

/**
 * Constructor-injection parameters that are explicitly exempt from `max-params`
 * counting. These are framework-provided singletons (NestJS) or platform
 * primitives whose presence does not reflect business-logic coupling:
 *   Logger, ConfigService, DataSource, Reflector, EventEmitter2, ModuleRef
 *
 * The lint rule below cannot express the exemption directly (max-params counts
 * positional arity, not identifiers). When a service genuinely needs more than
 * 3 business deps, it should be split per NESTJS-STANDARDS-FULL.md §Services.
 * The comment is preserved here so reviewers know the intended exemption set.
 */

export default tseslint.config(
  // 0. Global ignores
  {
    ignores: [
      '**/node_modules/**',
      '**/dist/**',
      '**/build/**',
      '**/out/**',
      '**/.next/**',
      '**/.turbo/**',
      '**/coverage/**',
      '**/.pnpm/**',
      '**/*.lock',
      'pnpm-lock.yaml',
      '.husky/_/**',
      // Tooling/config files at workspace roots that are JS-only or generated
      '**/next-env.d.ts',
      // Python services are not in scope for TS lint
      'services/**',
      // Build artifacts in extension (Vite-built minified bundles)
      'extension/content-scripts/**',
      'extension/dist/**',
      // Nested git worktrees created by parallel agents contain checked-out
      // historical commits of the dashboard that pre-date the current
      // eslint.config.mjs ruleset (e.g. inline `eslint-disable` directives
      // referencing rules that this config does not register at those paths
      // because the dashboard override is scoped to top-level `apps/dashboard/**`).
      // Lint each worktree from its own root; never traverse them from here.
      '.claude/worktrees/**',
    ],
  },

  // 1. JS recommended baseline
  js.configs.recommended,

  // 2. TypeScript recommended (non-type-checked for speed; promote later)
  ...tseslint.configs.recommended,

  // 3. Repo-wide TS rules
  {
    files: ['**/*.{ts,tsx,mts,cts}'],
    languageOptions: {
      parserOptions: {
        ecmaVersion: 2022,
        sourceType: 'module',
      },
    },
    rules: {
      // Per NESTJS-STANDARDS-FULL.md §Services: no service file >200 LOC.
      // Relaxed in test/repository overrides further down.
      'max-lines': [
        'error',
        // NB: ESLint core `max-lines` does not support `skipImports`; per
        // brief deviation, skipImports omitted (not part of rule schema).
        { max: 200, skipBlankLines: true, skipComments: true },
      ],
      // Per NESTJS-STANDARDS-FULL.md §DI: constructor deps ≤ 3 (excluding
      // framework-provided singletons Logger / ConfigService / DataSource /
      // Reflector / EventEmitter2 / ModuleRef — see header comment).
      'max-params': ['warn', { max: 3 }],
      // Allow common TS escape hatches; explicit exceptions live in code comments
      '@typescript-eslint/no-explicit-any': 'warn',
      '@typescript-eslint/no-unused-vars': [
        'warn',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_', caughtErrorsIgnorePattern: '^_' },
      ],
    },
  },

  // 4. Test files: relax LOC + allow `any` for mocks
  {
    files: ['**/*.spec.ts', '**/*.spec.tsx', '**/*.test.ts', '**/*.test.tsx', '**/*.e2e-spec.ts'],
    rules: {
      'max-lines': ['error', { max: 500, skipBlankLines: true, skipComments: true }],
      '@typescript-eslint/no-explicit-any': 'off',
    },
  },

  // 5. Repository files: data-access wide signatures + larger query graphs
  {
    files: ['**/*.repository.ts'],
    rules: {
      'max-lines': ['error', { max: 500, skipBlankLines: true, skipComments: true }],
    },
  },

  // 6. Dashboard React rules
  {
    files: ['apps/dashboard/**/*.{ts,tsx}'],
    languageOptions: {
      parserOptions: {
        ecmaFeatures: { jsx: true },
      },
      globals: {
        window: 'readonly',
        document: 'readonly',
        navigator: 'readonly',
        console: 'readonly',
        fetch: 'readonly',
      },
    },
    plugins: {
      react: reactPlugin,
      'react-hooks': reactHooksPlugin,
      'jsx-a11y': jsxA11yPlugin,
      unicorn: unicornPlugin,
      '@next/next': nextPlugin,
    },
    settings: { react: { version: 'detect' } },
    rules: {
      ...reactPlugin.configs.recommended.rules,
      ...reactHooksPlugin.configs.recommended.rules,
      ...jsxA11yPlugin.configs.recommended.rules,
      ...nextPlugin.configs.recommended.rules,
      ...nextPlugin.configs['core-web-vitals'].rules,
      'react/react-in-jsx-scope': 'off',
      'react/prop-types': 'off',
      // Enforce kebab-case filenames in the dashboard per
      // REACT-NEXTJS-STANDARDS.md §Naming. Promoted from warn to error in
      // sub-project D2 (kebab-case rename pass) so future drift is blocked
      // at lint-staged time. Dashboard is at full compliance as of D2.
      'unicorn/filename-case': ['error', { case: 'kebabCase' }],
    },
  },

  // 7. JS/MJS root configs use Node globals
  {
    files: ['**/*.{js,mjs,cjs}'],
    languageOptions: {
      globals: {
        process: 'readonly',
        console: 'readonly',
        module: 'readonly',
        require: 'readonly',
        __dirname: 'readonly',
        Buffer: 'readonly',
      },
    },
  }
);
