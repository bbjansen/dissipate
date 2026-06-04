# Toolchain Hardening — Design (DRAFT)

**Status:** DRAFT — awaiting user approval per Q1–Q4 of `docs/audits/2026-06-04-monorepo-refactor-gap-audit.md`. Specifically this spec assumes **Q2 = a (toolchain first)**. If a different sub-project is chosen, this spec is shelved without prejudice.

**Sub-project ID:** A (per gap-audit decomposition)
**Goal:** Make NestJS/TypeScript standards mechanically enforceable across all TS workspaces. No source-code refactor in this sub-project — only configuration, scripts, and pre-commit pipeline.

**Standards refs:** `~/.claude/coding-standards/PACKAGE-JSON-STANDARDS.md`, `NESTJS-STANDARDS-FULL.md` §Linting and Formatting, §Package Management.

---

## 1. Why this first

From the gap audit:

- Sub-projects B, C, D all _produce_ new/modified files. If toolchain isn't enforced first, those refactors will land without lint/format guarantees and immediately drift back from standards.
- The largest "production grade" gap identified by the audit is **no ESLint config / no Prettier / no pre-commit pipeline**. ESLint deps are installed and unused. The standards literally cannot be checked today.
- A is the only sub-project that touches zero source files. Reversible in one revert.

---

## 2. Scope (in / out)

### In scope

1. Root ESLint flat-config (`eslint.config.mjs`) compatible with ESLint 9 + `typescript-eslint` 8.
2. Per-workspace ESLint config inheritance pattern (no duplicate configs).
3. Root Prettier config (`.prettierrc`, `.prettierignore`).
4. Husky + lint-staged pre-commit pipeline.
5. Unified `pnpm` scripts at root: `lint`, `lint:fix`, `format`, `format:check`, `typecheck` already exists.
6. Version unification: `typescript` → `5.8.3` repo-wide; `vitest` → `3.2.2` repo-wide.
7. Wire existing `test:privacy:*` scripts (in root `package.json`) into pre-commit so the privacy guarantees in memory [[project_llm_providers]] / standards remain enforced.
8. Install repo-level pre-commit hook via `~/.claude/hooks/install-git-hooks.sh` (per global CLAUDE.md).
9. CI hook for the same checks (existing `.github/workflows/` or whatever exists — to be confirmed during implementation).

### Out of scope (defer to later sub-projects)

- Source-code lint _fixes_ beyond auto-fix (`eslint --fix`). Files that fail lint after auto-fix will be **`eslint-disable`'d at the directive-comment level with a TODO ref** to the relevant sub-project (B/C/D) so the toolchain ships green. The disables become the punch-list for D.
- Naming-suffix renames (`.service.ts` → `.publisher.ts` etc.) — D.
- Drizzle file deletions — B.
- Directory moves — C.
- NestJS 11 upgrade — E.
- Dashboard React-specific lint rules — depends on Q4.

---

## 3. Architecture

```
<repo-root>/
├── eslint.config.mjs              # NEW — flat config, ESLint 9
├── .prettierrc                    # NEW
├── .prettierignore                # NEW
├── .husky/                        # NEW
│   └── pre-commit                 # runs lint-staged
├── package.json                   # UPDATED — scripts, lint-staged, devDeps
├── tsconfig.base.json             # unchanged
└── apps/*/package.json            # UPDATED — typescript & vitest pinned
    libs/*/package.json            # UPDATED — typescript & vitest pinned
    infrastructure/package.json    # UPDATED — same
```

### ESLint config strategy

- Single root flat config exporting an array of configurations.
- Workspace-specific concerns expressed as `files: ['apps/api/**']` overrides inside the root config, NOT per-workspace `eslint.config.js` files. Reduces drift surface.
- Rule sets:
  - `@eslint/js` recommended
  - `typescript-eslint` recommended-type-checked
  - NestJS-specific rules: no service classes >200 LOC enforced via `max-lines` per-file; no `private` methods on `@Injectable()` classes enforced via custom rule (use `eslint-plugin-no-secrets`-style approach, or document as review-only if no clean rule exists — pick during implementation)
  - React rules for `apps/dashboard/**` only (per Q4 outcome)
  - Test files (`**/*.spec.ts`, `**/*.test.ts`): relax `max-lines`, allow `any` for mocks

### Prettier config

- 2-space indent, single quotes, trailing commas (es5), 100-col line width — match prevailing style in existing source. Confirm during implementation by sampling 10 random files.

### Pre-commit pipeline (lint-staged)

```json
{
  "*.{ts,tsx}": ["eslint --fix --max-warnings=0", "prettier --write"],
  "*.{js,mjs,json,md,yml,yaml}": ["prettier --write"],
  "package.json": ["node scripts/check-exact-versions.js"]
}
```

`scripts/check-exact-versions.js` enforces `PACKAGE-JSON-STANDARDS.md` (no `^`/`~`/`>=`/`*`).

### Privacy scripts wiring

Existing root scripts:

- `test:privacy:no-raw-text`
- `test:privacy:no-raw-embeddings`
- `test:privacy:no-hmac-keys`
- `test:privacy:no-plaintext-cookies`
- `test:privacy:pseudonymized-ids`

These run today only on demand. Wire all five into:

1. The husky `pre-commit` hook (after lint-staged) so commits fail on privacy violations.
2. CI on every PR.

---

## 4. Version unification

| Package                       | Current                               | Target                                                                                         |
| ----------------------------- | ------------------------------------- | ---------------------------------------------------------------------------------------------- |
| `typescript` (all workspaces) | 5.4.5 / 5.5.3 / 5.5.4 / 5.7.3 / 5.8.3 | **5.8.3**                                                                                      |
| `vitest` (all workspaces)     | 1.6.0 / 2.0.5 / 2.1.8 / 3.2.2         | **3.2.2**                                                                                      |
| `eslint`                      | 9.27.0 (root only)                    | **9.27.0** repo-wide if needed, but typically root-only is sufficient with hoisted node-linker |
| `@typescript-eslint/*`        | 8.32.0 (root only)                    | **8.32.0** repo-wide same as above                                                             |

Approach:

- Add to root `pnpm.overrides` block alongside existing `@nestjs/*` overrides.
- Remove individual `typescript` and `vitest` entries from per-workspace `devDependencies`, OR pin them to the matching exact version. Choose during implementation based on whether per-workspace `tsc` invocations need a local resolution.

---

## 5. Failure-mode handling

**Lint will not be clean on first run.** Standards-violation files exist (Section 2.2 of audit). Strategy:

1. Run `eslint --fix` repo-wide. Anything auto-fixable lands as part of A.
2. Files that still fail after auto-fix get a **file-level `/* eslint-disable rule-name -- TODO: sub-project D, see audits/2026-06-04 */`** with a reference to the planned sub-project that will fix them.
3. The list of disables becomes the punch-list for D. D's spec will track them explicitly.
4. CI/pre-commit pass green because all known violations are gated by explicit disables.

**This is the only place in the goal where TODO comments are introduced.** They reference a specific later sub-project per global CLAUDE.md operational rule on TODOs (acceptable because the TODO points to scheduled future work, not unfinished work in _this_ sub-project).

If user prefers no TODOs even with sub-project refs: fall back to per-file `.eslintignore` entries with a parallel `docs/audits/2026-06-04-lint-disables.md` ledger.

---

## 6. Verification

Done definition for sub-project A:

- [ ] `pnpm install` clean from fresh clone.
- [ ] `pnpm lint` runs across all workspaces, exits 0.
- [ ] `pnpm format:check` exits 0 (after a single bulk `pnpm format` run committed separately).
- [ ] `pnpm typecheck` exits 0 (assumes pre-existing failures are addressed or disabled with refs — TBD: confirm pre-existing typecheck failures during implementation).
- [ ] A new commit with a deliberate `^` in a `package.json` is blocked by pre-commit.
- [ ] A new commit with a Prettier violation is auto-fixed by pre-commit (with `git add` re-stage logic in husky hook).
- [ ] A new commit with an ESLint error not auto-fixable is blocked by pre-commit.
- [ ] All five `test:privacy:*` scripts run on pre-commit and CI; deliberate violation (test fixture in feature branch) blocks commit.
- [ ] Root `typescript` and `vitest` versions are unique in the lockfile (no drift).

Verification commands documented in this spec must run before sub-project A is considered done.

---

## 7. Risks & rollback

| Risk                                                                                                                                                   | Likelihood | Mitigation                                                                                                 |
| ------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------- | ---------------------------------------------------------------------------------------------------------- |
| Pre-existing typecheck errors in dirty-tree files (already seen: stats.controller.ts, ExecutiveSummaryReport.tsx) make `pnpm typecheck` red on day one | High       | Resolved by the user's tree-cleanup step happening _before_ A starts. Confirm tree clean before merging A. |
| ESLint 9 flat-config incompatibility with a workspace plugin                                                                                           | Medium     | Use only `@eslint/js` + `typescript-eslint` 8 in v1 of the config. Add plugins case-by-case.               |
| Pre-commit hook slows commits unacceptably                                                                                                             | Low        | lint-staged only runs on staged files, not repo-wide.                                                      |
| Privacy scripts assume specific paths that may shift after B/C                                                                                         | Medium     | A leaves them untouched; if they break later, fix in B/C as part of their scope.                           |

Rollback: revert the single PR. No source code changes to undo.

---

## 8. Open questions inside A (user input needed before implementation)

In addition to audit Q1–Q4:

1. **ESLint rule severity for "no private methods in `@Injectable()` classes":** error (blocks PRs) vs warn (advisory)? Recommendation: warn until D ships, then promote to error.
2. **Line-width for Prettier:** 80 / 100 / 120? Recommendation: sample existing source and match the mode.
3. **`eslint --fix` autofix commit policy:** one bulk autofix commit before A's PR, or include autofix in A's PR? Recommendation: separate bulk-autofix commit so A's diff is review-able.
4. **Pre-commit on TODO/FIXME:** Should pre-commit block any _new_ TODO/FIXME comments per global CLAUDE.md operational rule? Recommendation: yes, with the explicit allowlist for the sub-project-D references introduced in Section 5.

---

## 9. Out-of-scope confirmations

For clarity on what A does **not** do:

- A does not remove Drizzle. (B does.)
- A does not rename `infrastructure/` or `infra/`. (C does.)
- A does not split `rabbitmq.service.ts`. (D does.)
- A does not upgrade NestJS. (E does, if elected.)
- A does not touch Python `services/`.

---

## 10. Approval gate

Per brainstorming skill, this draft is presented for user review. The user must:

1. Confirm Q2 = A (toolchain first).
2. Answer Q1, Q3, Q4 from the gap-audit doc.
3. Answer the 4 open questions in Section 8 of this spec.
4. Approve or request changes to Sections 2–7.

On approval, this draft is renamed to remove the "(DRAFT)" suffix, committed, and the workflow proceeds to `superpowers:writing-plans` per the brainstorming skill terminal state.
