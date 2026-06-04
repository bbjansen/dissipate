# Monorepo Refactor — Gap Audit & Scope Decomposition

**Date:** 2026-06-04
**Status:** Awaiting user scope decision (Section 4)
**Reference standards:** `~/.claude/coding-standards/NESTJS-STANDARDS-FULL.md`, `PACKAGE-JSON-STANDARDS.md`, `REACT-NEXTJS-STANDARDS.md`

This audit was produced as a read-only pre-design step for the session-scoped goal _"refactor the monorepo till its up to standard and production-grade implementation using the latest NestJS and TypeScript standards."_ It exists to convert a broad goal into a sequenced set of bounded sub-projects, each of which will follow the brainstorm → spec → plan → execute loop in its own iteration.

The audit covers `apps/` and `libs/` only. Python `services/` are out of scope for "NestJS/TypeScript standards." The Chrome `extension/` is in scope but treated as a separate React-style workspace.

---

## 1. Current State Snapshot

### Stack baseline

- NestJS pinned to `10.4.22` via root `pnpm.overrides`. Standards doc requires `>=10.0.0`, so 10 is compliant; NestJS 11 is the _current latest_. Decision needed (Section 4, Q1).
- Node `>=22`, pnpm `>=10`, `node-linker=hoisted` (documented in `.npmrc` with rationale). Correct per standards.
- TypeORM `0.3.30` with 38 entities under `infrastructure/src/database/entities/` and 7 migrations.
- Drizzle still present alongside TypeORM (see Section 2.1) — migration genuinely incomplete.

### Workspace topology (`pnpm-workspace.yaml`)

```
apps/api               apps/analysis-pipeline    apps/dashboard (React)
apps/websocket-gateway libs/common libs/crypto libs/domain libs/queues
infrastructure (TS package)   extension
services/* (Python — excluded except llm-router, data-collector)
```

Top-level orphans: `src/` (legacy Drizzle remnants), `tests/unit/`, `tests/integration/` (superseded by per-package tests).

---

## 2. Gap Inventory

### 2.1 ORM dual-layer (highest-impact gap)

- 19 files still import `drizzle-orm` (legacy `infrastructure/database/schema/*.schema.ts`).
- `apps/websocket-gateway/src/db/drizzle-db.service.ts` _actively_ uses Drizzle at runtime.
- Root `drizzle.config.ts` still committed.
- `infrastructure/src/database/` has the TypeORM target state (entities + migrations).
- Memory record [[project_orm_choice]] notes the migration is in progress.

**Implication:** Until Drizzle is removed, "ORM standardization" is unfinished by definition.

### 2.2 NestJS standards violations (surgical, not pervasive)

| Violation type                              | Standard         | Offender count                          | Worst case                                 |
| ------------------------------------------- | ---------------- | --------------------------------------- | ------------------------------------------ |
| Service >200 LOC                            | NESTJS §Services | 4 services                              | `rabbitmq.service.ts` 366 LOC              |
| Private methods in service                  | NESTJS §Services | 4                                       | `rabbitmq`, `auth`, `tweet-sync`, `x-auth` |
| Constructor deps >3 (excl. Logger/Config)   | NESTJS §DI       | 4                                       | `tweet-sync.service.ts` 7 deps             |
| `.service.ts` overuse vs descriptive suffix | NESTJS §Naming   | 20 `.service.ts` files vs 5 descriptive | repo-wide                                  |

Additional flagged (not services but still >200 LOC, repository/utility):

- `graph-scanner.ts` 358, `graph.repository.ts` 307, `accounts.repository.ts` 248, `campaign.repository.ts` 231, `observation.ingestion.ts` 318, `x-auth.service.ts` 313.

The overlap between size, private-method, and dep-count violations is high — the same ~6 files. A bounded refactor pass closes most of this.

### 2.3 Toolchain & enforcement (largest "production grade" gap)

- **No ESLint config file at root or per-workspace.** ESLint deps installed (`eslint 9.27.0`, `@typescript-eslint/parser 8.32.0`) but unused.
- **No Prettier.**
- **No husky / lint-staged / pre-commit pipeline.**
- Existing `pnpm lint` script delegates to workspaces that have no lint scripts of their own.

**Implication:** None of the NestJS standards can be enforced automatically. Standards drift will reappear after every refactor without this layer. This is the single highest leverage sub-project.

### 2.4 Version drift across workspaces

| Workspace              | TypeScript | Test framework |
| ---------------------- | ---------- | -------------- |
| root                   | 5.8.3      | vitest 3.2.2   |
| apps/api               | 5.4.5      | vitest 1.6.0   |
| apps/analysis-pipeline | 5.7.3      | vitest 2.1.8   |
| apps/dashboard         | 5.5.3      | vitest 1.6.0   |
| apps/websocket-gateway | 5.5.4      | vitest 2.0.5   |

`@nestjs/common` is consistent at `10.4.22` across all workspaces.

**Implication:** Vitest drift spans **two major versions** (1.x ↔ 3.x). Test behavior is not deterministic across the monorepo. TypeScript drift is minor but still violates `PACKAGE-JSON-STANDARDS.md` (exact versions, unified toolchain).

### 2.5 Naming & structural collisions

- `infrastructure/` (workspace TS package: entities, migrations, `data-source.ts`) vs `infra/` (deploy: compose, k8s, grafana, prometheus, db SQL scripts). Recurring source of confusion when referring to "infra" in any documentation or PR.
- Top-level `src/infrastructure/database/` is dead Drizzle code, superseded by the `infrastructure/` package.
- Top-level `tests/unit/`, `tests/integration/` superseded by per-package `tests/`.

---

## 3. Proposed Sub-Project Decomposition

Each sub-project is independently shippable, has a clear "done" definition, and respects `NESTJS-STANDARDS-FULL.md` directly or unblocks future compliance.

| #     | Sub-project                                                                                                                                                                                                                                                                                  | Standards gap closed                                      | Estimated sessions | Risk                                                                | Reversibility                                          |
| ----- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------- | ------------------ | ------------------------------------------------------------------- | ------------------------------------------------------ |
| **A** | **Toolchain hardening** — root ESLint config, Prettier, husky+lint-staged, unify TypeScript to 5.8.3, unify Vitest to 3.2.2, add `pnpm lint:fix`/`format` scripts, add the pre-commit pipeline already referenced in global CLAUDE.md                                                        | §Linting, §Package Management                             | 1                  | Low                                                                 | Fully reversible (config-only)                         |
| **B** | **Drizzle removal** — migrate `websocket-gateway` to TypeORM, delete legacy `infrastructure/database/schema/`, delete top-level `src/infrastructure/database/`, delete root `drizzle.config.ts`, validate migrations cover the schema                                                        | §Entities, §Data Access                                   | 1–2                | Medium (websocket-gateway runtime change)                           | Reversible via git revert; needs integration test pass |
| **C** | **Structure cleanup** — rename `infrastructure/` → unambiguous name (e.g. `libs/persistence` per §Directory Structure) OR rename `infra/` → `deploy/`, retire top-level `src/` & `tests/` (move surviving content into proper workspaces)                                                    | §Directory Structure                                      | 0.5–1              | Low (mostly moves)                                                  | Reversible; PR-sized commits                           |
| **D** | **Targeted service refactor** — split `rabbitmq.service.ts`, `x-auth.service.ts`, `auth.service.ts`, `tweet-sync.service.ts`, `observation.ingestion.ts`; extract private methods to dedicated classes; rename to descriptive suffixes (`.publisher.ts`, `.handler.ts`, etc.); cap deps at 3 | §Services (200 LOC, no private methods, ≤3 deps), §Naming | 1–2                | Medium (touches auth & messaging)                                   | Per-service reversibility; needs unit-test coverage    |
| **E** | **NestJS 10 → 11 upgrade** _(optional)_                                                                                                                                                                                                                                                      | "Latest" framing, not strict standards compliance         | 1                  | Medium (breaking-change surface across all apps + libs + overrides) | Reversible via lockfile + override rollback            |

### Recommended order: **A → B → C → D → E**

Rationale:

- **A first** because every other sub-project produces files that should be lint/format-enforced from the moment they land. Doing A last means re-touching everything.
- **B next** because Drizzle removal eliminates one whole concern from C (the legacy `src/` directory) and is the largest single block of "incomplete" code in the repo.
- **C before D** because moving files first, then refactoring within them, gives cleaner diffs than the reverse.
- **D after C** because the services under refactor are likely candidates for relocation in C.
- **E last (and optional)** because the standards doc _does not require it_ (NestJS ≥10 is compliant). It's a "latest" goal, not a "standards" goal. Worth doing as a follow-up but not gating the rest.

---

## 4. Open Decisions (User Input Required)

### Q1. "Latest" interpretation: does the goal require NestJS 11?

- **a)** Yes — sub-project E is mandatory; add it to scope.
- **b)** No — staying on NestJS 10.4.22 satisfies the standards reference. E is dropped or deferred.
- **c)** Decide later — execute A–D first, revisit E when the standards-compliance baseline is set.

### Q2. First sub-project to design & execute?

- **a)** A — Toolchain hardening _(recommended; unblocks everything else)_
- **b)** B — Drizzle removal _(highest "incomplete migration" pain)_
- **c)** C — Structure cleanup
- **d)** D — Targeted service refactor
- **e)** All five as a single mega-spec _(not recommended — violates brainstorming-skill scoping guidance, and produces a multi-week plan no one will review well)_

### Q3. Working-tree handling once cleanup is done

- **a)** Each sub-project gets its own `refactor/<topic>` branch off clean `main`, merged via PR per global CLAUDE.md.
- **b)** Single long-lived `refactor/monorepo-standards` branch with PRs landing into it.
- **c)** Other (specify).

### Q4. Where does the React `apps/dashboard` fit?

- **a)** Out of scope for this goal — NestJS/TypeScript standards address backend; dashboard follows `REACT-NEXTJS-STANDARDS.md` in a separate goal.
- **b)** In scope for any TypeScript-level changes (TS version unification, ESLint config inheritance) but no React-specific refactor.
- **c)** Full scope — include React standards compliance in the plan.

---

## 5. What Does NOT Happen Without Approval

Per the active brainstorming-skill HARD-GATE, none of the following are performed until the user approves Section 4 answers and a per-sub-project design doc:

- No package.json edits, no dependency changes, no version bumps.
- No file deletions (Drizzle remnants stay until B is approved).
- No service splits, no renames.
- No new ESLint/Prettier configs (waiting on Q2).
- No commits to `main`. No branch creation until working tree is clean.

This document is the _only_ artifact produced as part of the pre-design step. It is reversible (it adds one untracked markdown file).

---

## 6. Append-Only Audit Log

Future iterations of this audit should append below rather than rewrite.

- `2026-06-04` — Initial audit & decomposition. Awaiting user input on Q1–Q4.
