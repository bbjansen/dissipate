# Structure Cleanup — Design (DRAFT)

**Status:** DRAFT — awaiting user batch approval alongside specs for A, B, D, E. User decisions (per audit doc Section 6, 2026-06-04 update): Q1 = Nest 11 mandatory (E in scope), Q2 = fan out all 5, Q3 = per-sub-project branch, Q4 = dashboard full scope incl. React standards.

**Sub-project ID:** C (per gap-audit decomposition)
**Goal:** Eliminate the `infrastructure/` vs `infra/` naming collision, retire the legacy top-level `src/` and `tests/{unit,integration}/` orphans, and leave the repo with one unambiguous workspace package for persistence code and one unambiguous deploy directory. No source-logic refactor in this sub-project — only renames, deletes, and import-path / config updates.

**Standards refs:** `~/.claude/coding-standards/NESTJS-STANDARDS-FULL.md` §Directory Structure (workspace `infrastructure/` is the canonical location for database/queue/storage integration code; no `index.ts` barrel files; one entity per file).

**Integration order vs other sub-projects (per audit Section 6):**

- A merges FIRST (toolchain). C inherits lint/format gates.
- E merges SECOND (Nest 11 baseline). C touches no Nest version surface.
- **B merges THIRD.** B deletes the top-level `src/infrastructure/database/schema/` (Drizzle), `src/infrastructure/database/connection.ts`, `src/infrastructure/database/privacy-invariant.test.ts`, the Drizzle migration `.sql` files under `src/infrastructure/database/migrations/`, and root `drizzle.config.ts`. C must **not** re-delete those files. C runs on the post-B tree and disposes of whatever remains under `src/` plus the standalone `tests/{unit,integration}/` trees.
- **C merges FOURTH.** D merges last and operates on the final layout C produces.

---

## 1. Why this now (and why not earlier)

From the gap audit:

- The `infrastructure/` (TS workspace package: TypeORM entities, migrations, `data-source.ts`) vs `infra/` (deploy: docker-compose, k8s, grafana, prometheus, db SQL scripts, rmq topology) collision is documented in §2.5 as "recurring source of confusion when referring to 'infra' in any documentation or PR." Every PR description, every Slack thread, every audit reads ambiguously.
- The top-level `src/` is a fossil of the pre-monorepo Drizzle setup. After B runs, what remains is mixed: a few TypeORM-flavoured files (`tokens.ts` references), a few `*.test.ts` files that target Drizzle and will be deleted by B, and a handful that genuinely belong somewhere (likely `libs/persistence` or `infrastructure/`).
- Top-level `tests/unit/` and `tests/integration/` are superseded by per-package `apps/*/test/`, `libs/*/tests/`, but were never retired. The unit tests inside `tests/unit/libs/common/` are duplicates / earlier-generation tests of code that now lives co-located in `libs/common/src/`.

C runs **after B** because B removes ~70% of the `src/` content. C handles the residue plus all the renames B does not touch.

---

## 2. Scope (in / out)

### In scope

1. **Rename decision (Section 3):** Resolve the `infrastructure/` vs `infra/` collision with a single rename. PICK ONE.
2. **Delete top-level `src/`** entirely after B has run. C confirms what is left, files anything still load-bearing into its proper workspace, deletes the rest.
3. **Delete top-level `tests/unit/`** entirely. Verify content is duplicated (or superseded) in `libs/common/src/**/*.spec.ts` per A's co-located test convention.
4. **Retain or relocate top-level `tests/integration/`** as the cross-workspace E2E harness (it tests the full pipeline; it has no workspace-local home). Move to `tests/e2e/` to disambiguate from per-package unit tests, OR move to `apps/api/test/e2e/` if the e2e is API-centric. Decision deferred to Section 4 with recommendation.
5. **Retain `tests/deploy-order.check.sh` and `tests/workspace.check.sh`** — these are repo-level CI checks, not per-package tests. Move to `scripts/checks/` to clarify their role.
6. **Update all references** to the renamed/relocated paths:
   - `pnpm-workspace.yaml`
   - All `apps/*/package.json` `dependencies` entries pinning `@dissipate/infrastructure`
   - All `apps/*/tsconfig.json` `paths` entries
   - All source imports (TypeScript paths and relative imports)
   - Root `package.json` `migration:*` scripts
   - Root `package.json` `db:seed:test` script
   - Root `drizzle.config.ts` (deleted by B — confirm before C runs)
   - Root `vitest.unit.config.ts` (includes path `tests/unit/**`)
   - `Dockerfile.dev` (`COPY infrastructure/package.json`)
   - `docker-compose.dev.yml` (`./infra/...` bind mounts — only if `infra/` itself is renamed)
   - `.github/workflows/privacy-invariant.yml` (references `src/infrastructure/database/migrations/*.sql` — B already deletes these, but the workflow steps will need replacement pointing at the TypeORM migrations under `infrastructure/src/database/migrations/`. This is technically a B leftover. **Coordination note (Section 7).**)
   - `docs/audits/` and `docs/plans/` referring to old paths — _do not rewrite history_; add a CHANGELOG.md note in `docs/` rather than editing past plans.
7. **Verify**: clean `pnpm install`, all workspace builds green, all per-package tests green, `pnpm migration:show` works, `docker-compose -f docker-compose.dev.yml config` resolves.

### Out of scope (defer to later sub-projects or other tracks)

- Lint config — A.
- Nest 11 upgrade — E.
- Drizzle removal — B.
- Service splits / `.service.ts` → descriptive suffix renames — D.
- React component splits — D (dashboard pass).
- Python `services/`. Out of repo-refactor scope per audit §1.
- Rewriting historical `docs/plans/` files to use new paths.
- Touching `infra/db/migrate.ts`, `infra/db/seed-dev.ts`, `infra/rmq/setup-topology.ts` — these stay where they are unless `infra/` itself is renamed. Their _import_ paths get updated if the TS workspace package is renamed (per option chosen in Section 3).

---

## 3. The rename decision

### Options considered

**Option A — Rename TS workspace package `infrastructure/` → `libs/persistence/`.** Keep `infra/` as the deploy directory.

- Aligns with `NESTJS-STANDARDS-FULL.md` §Directory Structure: external-integration code (database/entities/migrations/repositories) sits under an `infrastructure/` _subdirectory inside an application_, but in a monorepo it is conventionally lifted into a `libs/` workspace. `libs/persistence` is the explicit canonical name in the standards' monorepo guidance for "shared TypeORM entities + data-source + migrations" — and the project already uses `libs/common`, `libs/crypto`, `libs/domain`, `libs/queues`, so `libs/persistence` is naming-consistent with the existing libs lineup.
- "Persistence" is more accurate than "infrastructure" for what the package contains today: it is _entirely_ TypeORM entities, migrations, repositories, and data-source. No queue infrastructure (that's `libs/queues`), no HTTP clients, no storage adapters. The current name overpromises.
- `infra/` (deploy: compose, k8s, grafana, prometheus, db sql scripts, rmq topology) becomes unambiguous — "infra" universally means deploy/ops in industry usage. No competing meaning in the repo.
- 7 import sites + 4 package.json entries + 4 tsconfig paths to update (exhaustive list in Section 5).

**Option B — Rename `infra/` → `deploy/`.** Keep `infrastructure/` as the TS workspace package.

- Keeps the TS package name stable; lower diff churn on the application code.
- `deploy/` is also industry-standard naming for compose + k8s + monitoring config (Kubernetes Helm convention, Heroku-style `deploy/`).
- Touches more files than Option A on the ops side: every `docker-compose.dev.yml` bind mount (`./infra/...` × 6), every k8s manifest header comment, every `infra/scripts/*.sh` self-reference, the `migration:generate` script in root `package.json`, the `docker-compose.dev.yml` rabbitmq-init + db-init containers that invoke `node ... infra/rmq/setup-topology.ts` / `infra/db/migrate.ts` / `infra/db/seed-dev.ts`.
- Application code is untouched (zero changes to apps/, libs/, infrastructure/ TS sources).

**Option C — Keep both names; document the convention.**

- Rejected. The audit specifically called this out as a recurring confusion source. Documentation does not solve the cognitive collision; renames do.

### Recommendation: **Option A — `infrastructure/` → `libs/persistence/`.**

Justification:

1. Standards compliance: §Directory Structure says infrastructure code lives in `infrastructure/` _as a subdir of `src/`_, not as a top-level workspace called "infrastructure." Lifting it into `libs/persistence/` matches the standards' monorepo extension (consistent with `libs/common`, `libs/domain`).
2. Accurate naming: the package contains persistence concerns only. "Infrastructure" is the wrong umbrella.
3. `infra/` retains its intuitive meaning (deploy / ops); no project-wide retraining of mental model.
4. Touches fewer ops-side files (k8s YAMLs, shell scripts, compose bind mounts) — those reference `infra/` extensively and the diff would be enormous under Option B.
5. The lockfile entries pin `@dissipate/infrastructure@file:infrastructure` — renaming the workspace package gives a cleaner lockfile delta than renaming `infra/` (which is not a workspace and has no lockfile entry).

The remainder of this spec assumes Option A.

### Open Question Q-C1 (Section 4):

User must confirm Option A or override to Option B / something else.

---

## 4. Open decisions (user input required before implementation)

**Q-C1.** Rename direction: A (`infrastructure/` → `libs/persistence/`, default), B (`infra/` → `deploy/`), or C (keep both, just document).

**Q-C2.** Workspace package name: `@dissipate/persistence` (matches new path) or keep `@dissipate/infrastructure` (preserves import string in consumer code, only the filesystem path changes)?

- Recommendation: **rename to `@dissipate/persistence`** — half-renames are worse than full renames. Consumer imports change once.

**Q-C3.** Top-level `tests/integration/` destination:

- **(a)** Move to `tests/e2e/` (kept at repo root; reflects cross-workspace nature).
- **(b)** Move to `apps/api/test/e2e/pipeline.e2e-spec.ts` (the integration test is API-driven and exercises full pipeline through the API).
- **(c)** Move to a new `e2e/` workspace package (heaviest option, only worth it if more cross-workspace E2E is planned).
- Recommendation: **(a)** — minimal moves, accurate scope ("end-to-end across workspaces"), and `tests/e2e/` aligns with the standards doc's example (§Testing → "E2E Test Structure: `tests/e2e/`").

**Q-C4.** `scripts/deploy-order.sh` check: the existing `tests/deploy-order.check.sh` validates that `scripts/deploy-order.sh` lists deploy stages in the right order. Move to `scripts/checks/deploy-order.check.sh` to colocate? Recommendation: **yes**.

**Q-C5.** Should `docker/docker-compose.analysis-dev.yml` (the only file in top-level `docker/`) move under `infra/docker-compose/`? It's a dev-only analysis stack and the only orphan under `docker/`. Recommendation: **yes**, move to `infra/docker-compose/docker-compose.analysis-dev.yml`. Eliminates the `docker/` orphan directory entirely.

---

## 5. Concrete inventory & disposition

### 5.1 Top-level `src/` (after B has run)

B deletes:

- `src/infrastructure/database/connection.ts` + `connection.test.ts` (Drizzle conn)
- `src/infrastructure/database/privacy-invariant.test.ts` (re-implemented inside TypeORM workspace per B's plan)
- `src/infrastructure/database/migrations/*.sql` (all 19 SQL files)
- `src/infrastructure/database/migrations/meta/*.json` (Drizzle journal)
- `src/infrastructure/database/migrations/apply-migration.sh` (Drizzle apply script)
- `src/infrastructure/database/schema/*.ts` (all 25 `.schema.ts` files + `_vector.ts` + `index.ts`)
- `src/infrastructure/database/schema/*.test.ts` (5 schema-test files)
- `src/infrastructure/database/seed/test-seed.ts` + `test-seed.test.ts` (Drizzle-based)
- `src/infrastructure/database/repositories/observations.repository.ts` + `.test.ts` (Drizzle-based per B's audit)
- `src/infrastructure/database/gdpr/cascade-delete.ts` + `.test.ts` (Drizzle-based per B's audit)
- `src/infrastructure/database/migrations/hnsw-indexes.test.ts`, `retention-policies.test.ts`, `raw-payload-nulling.test.ts` (Drizzle migration tests)

**After B runs, `src/` should be empty.** C verifies this empirically (`find src -type f` returns nothing) then:

- `rmdir src/infrastructure/database/{schema,migrations/meta,migrations,seed,repositories,gdpr}`
- `rmdir src/infrastructure/database src/infrastructure src/`
- Delete root `tsconfig.json` `"include": ["src/**/*", ...]` entry (after also confirming `drizzle.config.ts` was removed by B).

**If B left files behind** (because B's scope ended at Drizzle removal and some file was not Drizzle): treat each survivor as a load-bearing residue. C's spec author cannot enumerate these without running B first; the implementation step is "for each surviving file, locate consumers via Grep, move to `libs/persistence/` if persistence-related, otherwise file a sub-bug." No survivor is expected based on the current inventory (all 38 files listed above are Drizzle or Drizzle-test).

### 5.2 Top-level `tests/`

| Path                                                      | Action                                                                       | Justification                                                                                                                                               |
| --------------------------------------------------------- | ---------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `tests/unit/setup.ts`                                     | DELETE                                                                       | One-line `import 'reflect-metadata'` — co-located test setup belongs per-package in `apps/*/test/setup.ts` and `libs/*/tests/setup.ts` which already exist. |
| `tests/unit/libs/common/database/pagination.dto.spec.ts`  | DELETE, verify covered in `libs/common/src/database/pagination.dto.spec.ts`  | The test belongs co-located per A's testing convention.                                                                                                     |
| `tests/unit/libs/common/database/drizzle.module.spec.ts`  | DELETE (Drizzle test, superseded by B)                                       | B retires `drizzle.module` itself. Test is obsolete.                                                                                                        |
| `tests/unit/libs/common/database/base.repository.spec.ts` | DELETE, verify covered in `libs/common/src/database/base.repository.spec.ts` | Same as pagination.                                                                                                                                         |
| `tests/unit/libs/common/cache/cache.module.spec.ts`       | DELETE, verify covered in `libs/common/src/cache/cache.module.spec.ts`       | Same.                                                                                                                                                       |
| `tests/unit/libs/common/cache/cache.service.spec.ts`      | DELETE, verify covered in `libs/common/src/cache/cache.service.spec.ts`      | Same.                                                                                                                                                       |
| `tests/unit/libs/common/health/redis.health.spec.ts`      | DELETE, verify covered in `libs/common/src/health/redis.health.spec.ts`      | Same.                                                                                                                                                       |
| `tests/unit/libs/common/health/database.health.spec.ts`   | DELETE, verify covered in `libs/common/src/health/database.health.spec.ts`   | Same.                                                                                                                                                       |
| `tests/unit/` directory                                   | DELETE after all files moved/verified                                        | Empty.                                                                                                                                                      |
| `tests/integration/Dockerfile.testrunner`                 | MOVE → `tests/e2e/Dockerfile.testrunner` (per Q-C3 recommendation)           | E2E harness Dockerfile.                                                                                                                                     |
| `tests/integration/setup.ts`                              | MOVE → `tests/e2e/setup.ts`                                                  | Cross-workspace E2E setup utilities.                                                                                                                        |
| `tests/integration/e2e-pipeline.test.ts`                  | MOVE → `tests/e2e/pipeline.e2e-spec.ts`                                      | Rename to `.e2e-spec.ts` per Nest standard.                                                                                                                 |
| `tests/integration/docker-compose.test.yml`               | MOVE → `tests/e2e/docker-compose.test.yml`                                   | Used by the E2E run.                                                                                                                                        |
| `tests/integration/` directory                            | DELETE                                                                       | Replaced by `tests/e2e/`.                                                                                                                                   |
| `tests/deploy-order.check.sh`                             | MOVE → `scripts/checks/deploy-order.check.sh`                                | Repo-level CI check, not per-package test.                                                                                                                  |
| `tests/workspace.check.sh`                                | MOVE → `scripts/checks/workspace.check.sh`                                   | Same.                                                                                                                                                       |
| `tests/` directory                                        | After above moves, contains only `tests/e2e/`. Keep.                         | Standards §Testing → `tests/e2e/` is the canonical E2E location.                                                                                            |

**Verification step (C-only):** for each `tests/unit/libs/common/**/*.spec.ts` file, run a content diff against the supposed co-located equivalent under `libs/common/src/`. If the co-located file does not yet exist, MOVE rather than DELETE (preserve coverage). The current grep returns zero matches for `libs/common/**/*.spec.ts`, so all 7 unit-spec files are at risk of being unique coverage. **Implementation must copy-then-delete, not delete-blind.** This becomes Step 1 of the C implementation plan.

### 5.3 Workspace package rename: `infrastructure/` → `libs/persistence/`

Files moved:

```
infrastructure/package.json              → libs/persistence/package.json
infrastructure/tsconfig.json             → libs/persistence/tsconfig.json
infrastructure/src/**/*                  → libs/persistence/src/**/*
infrastructure/database/**/*             → libs/persistence/database/**/*
                                           (note: 38 .schema.ts files —
                                            confirm they survive B; B's
                                            scope is to delete Drizzle
                                            schemas. If B deletes
                                            infrastructure/database/schema/
                                            wholesale, this row collapses.
                                            Coordination note in Section 7.)
```

Renamed package identity:

```diff
- "name": "@dissipate/infrastructure",
+ "name": "@dissipate/persistence",
```

Consumer-side updates (exhaustive list from the grep run):

**`apps/api/package.json`** (2 lines):

```diff
- "@dissipate/infrastructure": "workspace:*",
+ "@dissipate/persistence": "workspace:*",
- "@dissipate/infrastructure": { ... dependenciesMeta entry ... }
+ "@dissipate/persistence": { ... }
```

**`apps/api/tsconfig.json`** (1 line in `paths`):

```diff
- "@dissipate/infrastructure": ["../../infrastructure/src/index.ts"],
+ "@dissipate/persistence": ["../../libs/persistence/src/index.ts"],
```

**`apps/analysis-pipeline/package.json`** — same 2 lines.

**`apps/analysis-pipeline/tsconfig.json`** — same 1 line.

**Source imports** (exhaustive grep returns):

- `apps/api/src/app/modules/shield/shield.module.ts` — `@dissipate/infrastructure/database/entities/shield-audit-event.entity`
- `apps/api/src/app/modules/shield/shield-audit.repository.ts` — `@dissipate/infrastructure/database/entities/shield-audit-event.entity`
- `apps/api/src/app/modules/auth/auth.module.ts` — `@dissipate/infrastructure/database/entities/dashboard-user.entity`
- `apps/api/src/app/modules/deletion/deletion.module.ts` — `@dissipate/infrastructure/database/entities/deletion-audit.entity`
- `apps/api/src/app/modules/deletion/repositories/deletion-audit.repository.ts` — same
- `apps/api/src/app/modules/network/network.repository.ts` — 2 imports (`Edge`, `Account` entities)

All become `@dissipate/persistence/database/entities/...`.

**Relative imports to `infrastructure/database/tokens.ts`** (these use relative paths, not the workspace alias):

- `libs/common/src/redis/redis.module.ts` — `../../../../infrastructure/database/tokens`
- `libs/common/src/services/token.service.ts` — `../../../../infrastructure/database/tokens`
- `libs/common/src/guards/jwt-auth.guard.ts` — `../../../../infrastructure/database/tokens`
- `apps/api/src/app.module.ts` — `../../../infrastructure/database/tokens`
- `apps/api/src/app/modules/auth/auth.service.ts` — `../../../../../../infrastructure/database/tokens`
- `apps/api/src/app/modules/auth/strategies/jwt-refresh.strategy.ts` — `../../../../../../../infrastructure/database/tokens`
- `apps/api/src/app/modules/tweet-sync/tweet-sync.service.ts` — `../../../../../../infrastructure/database/tokens`
- `apps/api/src/app/modules/deletion/publishers/deletion.publisher.ts` — `../../../../../../../infrastructure/database/tokens`
- `apps/api/test/e2e/observation-batch.e2e-spec.ts` — `../../../../infrastructure/database/tokens`
- `apps/api/nest-inline-test.ts` — `../../infrastructure/src/database/database.config`
- `apps/api/nest-cross-test.ts` — `../../infrastructure/src/database/database.module`
- `apps/api/src/nest-cross-test.ts` — `../../../../../infrastructure/src/database/database.module`
- `apps/api/src/app/modules/deletion/cascade/deletion-cascade.executor.ts` — JSDoc comment only, `src/infrastructure/database/...`

**Recommended fix policy for relative imports:** convert all to the workspace alias `@dissipate/persistence/...` instead of fixing the dot-counts. Standards §Directory Structure does not require this, but it is much more robust against future moves. Decision deferred to Section 4 as Q-C6 (implicit, recommend yes).

**Root `package.json` script updates:**

```diff
- "db:seed:test": "tsx src/infrastructure/database/seed/test-seed.ts",
  (DELETED — B removes the seed file, the script becomes dead. Verify
   B's spec covers this; if not, C deletes the script line.)

- "migration:run":  "TS_NODE_PROJECT=infrastructure/tsconfig.json pnpm exec typeorm-ts-node-commonjs migration:run     -d infrastructure/src/database/data-source.ts",
+ "migration:run":  "TS_NODE_PROJECT=libs/persistence/tsconfig.json pnpm exec typeorm-ts-node-commonjs migration:run     -d libs/persistence/src/database/data-source.ts",
- "migration:revert":"TS_NODE_PROJECT=infrastructure/tsconfig.json pnpm exec typeorm-ts-node-commonjs migration:revert  -d infrastructure/src/database/data-source.ts",
+ "migration:revert":"TS_NODE_PROJECT=libs/persistence/tsconfig.json pnpm exec typeorm-ts-node-commonjs migration:revert  -d libs/persistence/src/database/data-source.ts",
- "migration:show":  "TS_NODE_PROJECT=infrastructure/tsconfig.json pnpm exec typeorm-ts-node-commonjs migration:show    -d infrastructure/src/database/data-source.ts",
+ "migration:show":  "TS_NODE_PROJECT=libs/persistence/tsconfig.json pnpm exec typeorm-ts-node-commonjs migration:show    -d libs/persistence/src/database/data-source.ts",
- "migration:generate":"TS_NODE_PROJECT=infrastructure/tsconfig.json node -r @swc-node/register -r reflect-metadata infra/db/migration-generate.ts",
+ "migration:generate":"TS_NODE_PROJECT=libs/persistence/tsconfig.json node -r @swc-node/register -r reflect-metadata infra/db/migration-generate.ts",
- "test:int": "docker compose -f tests/integration/docker-compose.test.yml ...",
+ "test:int": "docker compose -f tests/e2e/docker-compose.test.yml ...",
```

**Root `tsconfig.json` cleanup:**

```diff
- "include": ["src/**/*", "drizzle.config.ts", "vitest.config.ts", "scripts/**/*"]
+ "include": ["vitest.config.ts", "scripts/**/*"]
```

(`drizzle.config.ts` deleted by B; `src/**/*` deleted by C.)

**Root `vitest.unit.config.ts`:**

```diff
- include: ['tests/unit/**/*.spec.ts'],
- setupFiles: ['tests/unit/setup.ts'],
  (Both deleted. The whole unit vitest config either goes away — per-package
   vitest runs cover this — or is repurposed to point at the e2e tree. C's
   recommendation: delete vitest.unit.config.ts entirely; the per-package
   `vitest.config.ts` files in apps/*/test and libs/*/tests handle units.
   tests/e2e/ gets its own vitest config inside that directory.)
```

**Root `vitest.config.ts`** stays as-is — its glob is `src/**/*.test.ts` and after src/ deletion it matches nothing. C **removes** the root `vitest.config.ts` along with `vitest.unit.config.ts` because both target trees that no longer exist. (Add this as Q-C7: confirm.)

**`Dockerfile.dev`:**

```diff
- COPY infrastructure/package.json  infrastructure/package.json
+ COPY libs/persistence/package.json  libs/persistence/package.json
```

**`docker-compose.dev.yml`:** no changes under Option A (infra/ untouched; the compose file does not reference `infrastructure/` directly — workspace deps are resolved at install time inside the container).

**`pnpm-workspace.yaml`:**

```diff
  packages:
    - 'apps/*'
    - 'libs/*'
    - 'services/*'
    - '!services/llm-router'
    - '!services/data-collector'
    - 'extension'
-   - 'infrastructure'
+   # 'libs/*' already covers libs/persistence
```

**`infra/db/migrate.ts`, `infra/db/seed-dev.ts`, `infra/db/migration-generate.ts`:**

```diff
- import dataSource from '../../infrastructure/src/database/data-source';
+ import dataSource from '../../libs/persistence/src/database/data-source';
- import { Collector } from '../../infrastructure/src/database/entities/collector.entity';
+ import { Collector } from '../../libs/persistence/src/database/entities/collector.entity';
- const DATA_SOURCE = 'infrastructure/src/database/data-source.ts';
+ const DATA_SOURCE = 'libs/persistence/src/database/data-source.ts';
```

**`.github/workflows/privacy-invariant.yml`** — **B coordination required.** Currently runs:

```yaml
run: DATABASE_URL="$DATABASE_URL" bash src/infrastructure/database/migrations/apply-migration.sh
run: psql "$DATABASE_URL" -f src/infrastructure/database/migrations/0002_hnsw_indexes.sql
run: psql "$DATABASE_URL" -f src/infrastructure/database/migrations/0003_retention_policies.sql
run: npx vitest run src/infrastructure/database/privacy-invariant.test.ts
```

B deletes all four referenced files. The workflow currently breaks the moment B lands. **B's spec must replace these steps with TypeORM-equivalent commands (`pnpm migration:run` plus a relocated privacy-invariant test under `libs/persistence/src/database/privacy-invariant.spec.ts`).** If B has not addressed this, C cannot fix it without re-implementing privacy-invariant logic, which is out of scope. Action: **flag in B's review.** See Section 7.

### 5.4 `docker/` directory (only one orphan file)

`docker/docker-compose.analysis-dev.yml` → MOVE → `infra/docker-compose/docker-compose.analysis-dev.yml` (per Q-C5 recommendation). Then `rmdir docker/`.

Update any references:

- `docs/plans/2026-05-17-analysis-pipeline-plan.md` references the old path — do not edit historical plans; the doc-changelog covers this.
- No live YAML or scripts reference it.

### 5.5 Top-level orphan audit (other dirs)

| Top-level dir                                                                | Status                                  | C action                                         |
| ---------------------------------------------------------------------------- | --------------------------------------- | ------------------------------------------------ |
| `apps/`, `libs/`, `services/`, `extension/`                                  | Workspaces, justified                   | None                                             |
| `infra/`                                                                     | Deploy directory, kept (Option A)       | None                                             |
| `infrastructure/`                                                            | Renamed to `libs/persistence/`          | Rename per 5.3                                   |
| `src/`                                                                       | Legacy Drizzle remnants                 | Delete per 5.1                                   |
| `tests/`                                                                     | Mixed orphan + e2e                      | Restructure per 5.2                              |
| `docker/`                                                                    | Single orphan compose file              | Move per 5.4                                     |
| `scripts/`                                                                   | Justified (CI scripts + privacy checks) | None (gain new `scripts/checks/` subdir per 5.2) |
| `docs/`                                                                      | Justified                               | None                                             |
| `node_modules/`, `.pnpm-store/`, `.git/`, `.github/`, `.claude/`, `.claire/` | Justified                               | None                                             |
| `Dockerfile.dev`, root `docker-compose.*.yml`, root configs                  | Justified                               | None                                             |
| `drizzle.config.ts`                                                          | Deleted by B                            | None                                             |
| Root `tsconfig.json`, `vitest.config.ts`, `vitest.unit.config.ts`            | Updated/removed per 5.3                 | Per 5.3                                          |

No further orphans identified.

---

## 6. Verification (definition of done)

- [ ] `find src -type f` returns empty (or directory does not exist).
- [ ] `find infrastructure -type f` returns empty (or directory does not exist).
- [ ] `ls libs/` shows `common`, `crypto`, `domain`, `persistence`, `queues`.
- [ ] `find tests -type d` returns only `tests` and `tests/e2e`.
- [ ] `find docker -type f` returns empty.
- [ ] `grep -r "@dissipate/infrastructure" .` excluding `node_modules`, `pnpm-lock.yaml`, `.git/`, and historical `docs/plans/` returns zero hits.
- [ ] `grep -r "src/infrastructure" .` excluding the same paths returns zero hits.
- [ ] `pnpm install` clean from fresh clone (lockfile regenerated for `@dissipate/persistence`).
- [ ] `pnpm -r build` exits 0 in all workspaces.
- [ ] `pnpm -r typecheck` exits 0.
- [ ] `pnpm -r test` exits 0.
- [ ] `pnpm migration:show` connects to the dev DB and lists migrations.
- [ ] `docker compose -f docker-compose.dev.yml config` exits 0 (no broken bind mounts).
- [ ] `bash scripts/checks/deploy-order.check.sh` exits 0.
- [ ] `bash scripts/checks/workspace.check.sh` exits 0 (new check: `pnpm ls` must show `@dissipate/persistence`, not `@dissipate/infrastructure`). **C must update this check.**
- [ ] `.github/workflows/privacy-invariant.yml` runs green on a draft PR — gated on B fixing the migration paths (see Section 7).

---

## 7. Coordination notes with sub-project B

C cannot complete cleanly unless B has done the following first. C's plan will include a precondition gate that fails if any of these are unmet:

1. **B has deleted `src/infrastructure/database/`** entirely (Drizzle schemas, migrations, seed, repositories, gdpr, tests). C's spec assumes a clean `src/` post-B.
2. **B has deleted root `drizzle.config.ts`.** C removes the `tsconfig.json` include for it.
3. **B has updated `.github/workflows/privacy-invariant.yml`** to invoke TypeORM-based migrations and a relocated `privacy-invariant.spec.ts` inside `libs/persistence/`. If B does not, C raises a coordination ticket; C does **not** silently inline-fix the workflow because the privacy-invariant test content is B's domain.
4. **B has removed root `package.json` script `db:seed:test`** (or replaced it with the TypeORM seed equivalent). C only renames `migration:*` scripts; the seed script is B's call.
5. **B has updated `infra/db/seed-dev.ts`** if its import targets shifted (B may move the seed file into `libs/persistence/database/seed/` per TypeORM convention; if so, C's path-rewrite for `infra/db/seed-dev.ts` collapses).

If B's PR fails to address any of these, C raises a blocking comment on B's PR before merging C.

---

## 8. Risks & rollback

| Risk                                                                                                      | Likelihood                                              | Mitigation                                                                                                                                                                                                                                                 |
| --------------------------------------------------------------------------------------------------------- | ------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `tests/unit/libs/common/**` files contain unique coverage not in `libs/common/src/`                       | High (grep showed zero co-located specs in libs/common) | Implementation Step 1: copy-then-delete with per-file equivalence check. If no equivalent exists, copy to `libs/common/src/<area>/<name>.spec.ts` and verify it runs there.                                                                                |
| Lockfile churn from renaming `@dissipate/infrastructure` → `@dissipate/persistence` is large              | High                                                    | Expected; commit lockfile in same PR. Reviewer skips lockfile per repo convention.                                                                                                                                                                         |
| Some relative-path consumer of `infrastructure/` was missed by the grep (e.g. dynamic require)            | Low                                                     | Build + typecheck + per-package tests catch import errors. Verification gates explicitly run all three.                                                                                                                                                    |
| `.github/workflows/privacy-invariant.yml` breaks between B-merge and C-merge                              | High during the gap                                     | Mitigated by B addressing it as part of B's own PR (Section 7 item 3).                                                                                                                                                                                     |
| `docker-compose.dev.yml` rabbitmq-init / db-init containers fail because they bind-mount paths that moved | Medium                                                  | Under Option A, only `infrastructure/` moves and the compose file does not bind-mount `infrastructure/`. Verified by grep — `docker-compose.dev.yml` only references `./infra/...`. Safe under Option A. Under Option B (rejected), would be a large risk. |
| Historical `docs/plans/` files cite old paths                                                             | Certainty (already true)                                | Out of scope. Add a single doc CHANGELOG entry in `docs/CHANGELOG.md` documenting the C rename and the cutoff date. Past plans stay as-is.                                                                                                                 |

**Rollback:** revert the single PR. All changes are renames + deletes; no behavior changes. Restoration is a `git revert <merge-commit>`.

---

## 9. Out-of-scope confirmations

For clarity on what C does **not** do:

- C does not write ESLint configs. (A does.)
- C does not delete Drizzle code. (B does — C runs after B.)
- C does not split `rabbitmq.service.ts` or any other service. (D does, on C's final layout.)
- C does not upgrade NestJS. (E does.)
- C does not touch Python `services/`.
- C does not rewrite historical plans under `docs/plans/`. A single `docs/CHANGELOG.md` entry is the only docs update.
- C does not move per-package tests; only the top-level orphans.

---

## 10. Approval gate

Per brainstorming skill, this draft is presented for user review. The user must:

1. Confirm or override Q-C1 (rename direction; default Option A).
2. Confirm or override Q-C2 (`@dissipate/persistence` package name).
3. Confirm or override Q-C3 (e2e location; default `tests/e2e/`).
4. Confirm Q-C4 (move `*.check.sh` to `scripts/checks/`).
5. Confirm Q-C5 (move `docker/docker-compose.analysis-dev.yml` into `infra/docker-compose/`).
6. Confirm implicit Q-C6 (convert relative `../../infrastructure/...` imports to workspace alias `@dissipate/persistence/...`).
7. Confirm Q-C7 (delete root `vitest.config.ts` and `vitest.unit.config.ts`; rely on per-package + `tests/e2e/vitest.config.ts`).
8. Approve or request changes to Sections 2–7.

On approval, this draft is renamed to remove the "(DRAFT)" suffix, committed, and the workflow proceeds to `superpowers:writing-plans` per the brainstorming skill terminal state.

---

## 11. Self-Review Patches (2026-06-04)

Cross-spec self-review surfaced contradictions with B that C must resolve. The items below take precedence over §5.3 where they conflict.

### 11.1 Top-level `infrastructure/database/` is deleted by B, NOT moved by C (BLOCKER 1 resolution)

The earlier §5.3 row planning to move `infrastructure/database/` → `libs/persistence/database/` is REMOVED. B's spec §2 deletes the entire `infrastructure/database/` Drizzle schema tree wholesale. C operates only on:

- `infrastructure/src/` (TS source: entities, migrations, data-source, database.config)
- `infrastructure/tokens.ts` (post-B location is `infrastructure/src/database/tokens.ts`)
- `infrastructure/package.json` + `tsconfig.json`

The post-C target structure for the persistence package is therefore:

```
libs/persistence/
├── package.json    (renamed @dissipate/persistence)
├── tsconfig.json
└── src/
    ├── database/
    │   ├── data-source.ts
    │   ├── database.config.ts
    │   ├── tokens.ts
    │   ├── entities/
    │   └── migrations/
    └── index.ts
```

Nothing under the old top-level `infrastructure/database/` exists by the time C runs.

### 11.2 Import alias post-rename (clarifies §5.3)

All consumers of the persistence package after C MUST import via `@dissipate/persistence/...` (not `@dissipate/infrastructure/...`). C's PR includes a codemod step:

```bash
# Across apps/*/src and libs/*/src:
rg -l '@dissipate/infrastructure' | xargs sed -i '' 's|@dissipate/infrastructure|@dissipate/persistence|g'
```

The codemod runs as a single commit in C's PR, separable for review.

### 11.3 Coordination with D (clarifies §7 dependency arrow)

D's spec entity-import paths assume post-C aliases. C MUST land before D regardless of integration order edge cases. C's PR is therefore the "last gate" before D can branch.
