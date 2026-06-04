# Drizzle Removal — Design (DRAFT)

**Status:** DRAFT — awaiting user batch approval alongside specs for A, C, D, E. User decisions (per audit doc Section 6, 2026-06-04 update): Q1 = Nest 11 mandatory (E in scope), Q2 = fan out all 5, Q3 = per-sub-project branch, Q4 = dashboard full scope incl. React standards.

**Sub-project ID:** B (per gap-audit decomposition)
**Goal:** Remove every Drizzle code path from the monorepo. Replace `websocket-gateway`'s runtime DB access with TypeORM, delete legacy schema/migration/connection trees, drop the root `drizzle.config.ts`, and confirm the 7 existing TypeORM migrations fully cover the schema state previously described by Drizzle.

**Standards refs:** `~/.claude/coding-standards/NESTJS-STANDARDS-FULL.md` §Entities (one entity per file, snake_case columns, singular table names, indexed FKs, enums), §Modules (`TypeOrmModule.forFeature`), §Services.

**Integration order vs other sub-projects (per audit Section 6 update):**

- **B merges after A** so ESLint enforces the standards on the new TypeORM repository/entity code introduced here (no untyped `Repository<>` leaks, no `private` methods on the new `Injectable`).
- **B merges after E** because Nest 11 may require a `@nestjs/typeorm` minor bump above the currently pinned `11.0.1`. Doing B before E would force a second touch of the same module imports inside `websocket-gateway`.
- **B merges before C** because B's deletions retire roughly two-thirds of the top-level `src/` tree that C is otherwise responsible for. Doing C first would create file moves that B then has to immediately delete.
- **B merges before D** because D's targeted service refactor touches `tweet-sync.service.ts`, `x-auth.service.ts`, etc., which currently import from `infrastructure/database/tokens.ts`. B clarifies (and documents) that `tokens.ts` survives the cleanup so D doesn't have to second-guess it.

Concretely on the integration train: **A → E → B → C → D**.

---

## 1. Why this now

From the gap audit and direct repo inspection:

- The "ORM standardization" gap is the largest single block of stale code in the repo. `infrastructure/database/schema/` contains **34 Drizzle schema files** describing **33 tables**, every one of which is already covered by a TypeORM migration. They are pure dead weight.
- The legacy `src/infrastructure/database/` tree contains an older Drizzle schema _plus_ `.sql` files numbered `0000…0017`, Drizzle migration `meta/*.json`, a stale `connection.ts`/`closeDb` runtime, GDPR cascade code, and a `seed/test-seed.ts` — none of which is referenced by any active workspace.
- `apps/websocket-gateway/src/db/drizzle-db.service.ts` is _misnamed_: it doesn't import `drizzle-orm` at all. It uses the raw `postgres` driver (`postgres` 3.4.4) to run one parameterised query. The class name is the only remaining "Drizzle" marker in the live runtime — which is exactly the kind of carried-forward debt B exists to clear.
- **Zero `package.json` files in the repo declare `drizzle-orm` or `drizzle-kit`** today. The dependency was already pulled (likely by an earlier in-flight migration). The orphaned source still imports the package, so a fresh `pnpm install` followed by `pnpm typecheck` of the affected files would fail. The repo is in a half-state.
- Root `drizzle.config.ts` (12 lines) still points at `./src/infrastructure/database/schema/*.schema.ts` — a directory whose contents have been superseded.
- Root `scripts/migrate.ts` still references `drizzle-orm/node-postgres` and would crash if run. The TypeORM equivalent is `pnpm migration:run` (defined in root `package.json` line 12).

These artefacts make the ORM story ambiguous to any new contributor and block sub-project D's service refactor from being meaningfully reviewable.

---

## 2. Scope (in / out)

### In scope

1. **Replace `apps/websocket-gateway` DB access with TypeORM.**
   - Delete `apps/websocket-gateway/src/db/drizzle-db.service.ts`.
   - Create `apps/websocket-gateway/src/auth/collector.repository.ts` — a thin `Injectable` wrapping `Repository<Collector>` (entity imported from `@dissipate/infrastructure/database/entities/collector.entity`). Single method: `findActiveByKeyHash(hash: string): Promise<CollectorMeta | null>`.
   - Update `apps/websocket-gateway/src/auth/auth.module.ts` to import `TypeOrmModule.forFeature([Collector])` and provide the new repository.
   - Update `ApiKeyResolver`'s `db` constructor dependency type to match the new repository's `findActiveByKeyHash` shape.
   - Add a root `TypeOrmModule.forRoot` (or `forRootAsync` reading `DATABASE_URL` via `loadAndValidateConfig()`) at `apps/websocket-gateway/src/app.module.ts` if absent. Confirm during implementation; if `app.module.ts` doesn't exist as a Nest root, wire it through whatever module the gateway boots from.
   - Drop `postgres@3.4.4` from `apps/websocket-gateway/package.json` `dependencies`. Add `@nestjs/typeorm`, `typeorm`, `pg` via the existing root `pnpm.overrides` (versions already unified: `@nestjs/typeorm@11.0.1`, `typeorm@0.3.30`, `pg@8.14.1`).

2. **Delete legacy Drizzle schema tree.**
   - Delete all 34 files under `infrastructure/database/schema/` (33 `*.schema.ts` + `_vector.ts` + `index.ts`).
   - Delete `infrastructure/database/migrations/` (contains only `001_add_missing_columns.sql` — verify it's already represented in a TypeORM migration; if not, fold the columns into a new TypeORM migration as part of B).
   - Delete `infrastructure/database/seeds/seed-campaign-metadata.sql` (verify whether it's consumed; if needed, port to a TypeORM `data-source` seed file under `infrastructure/src/database/seeds/`).
   - **Keep** `infrastructure/database/tokens.ts`. It exports DI symbols (`REDIS_AUTH_CONNECTION`, `REDIS_RATELIMIT_CONNECTION`, `RABBITMQ_CONNECTION`, `EXCHANGE`) which are referenced by ~20 modules in `apps/api`. Rename the misleading `DRIZZLE_CONNECTION` symbol to `POSTGRES_CONNECTION` and update its **2 referencing test files** (`apps/api/test/unit/stats/stats.repository.spec.ts`, `apps/api/test/e2e/observation-batch.e2e-spec.ts`). Move the surviving tokens file to `infrastructure/src/database/tokens.ts` so the whole top-level `infrastructure/database/` directory can be deleted.

3. **Delete top-level `src/infrastructure/database/` tree.**
   - Delete `connection.ts`, `connection.test.ts`, all of `gdpr/`, all of `migrations/` (including the 18 `.sql` files + `meta/_journal.json` + per-version snapshots), `privacy-invariant.test.ts`, `repositories/`, `schema/` (16 files), `seed/`.
   - Net effect: `/Users/bob.jansen/projects/dissipate/src/` becomes empty and is removed in C.

4. **Delete root `drizzle.config.ts`.**

5. **Rewrite root `scripts/migrate.ts`.** Strip the `drizzle-orm` migrator stage. Keep stage 2 (TimescaleDB DDL) and stage 3 (pgvector indexes) — they're already covered by `infrastructure/src/database/migrations/1780486994100-CreateHypertables.ts` and `1780486994200-CreateVectorIndexes.ts`. **Decision needed (Open Question 1 below):** delete `scripts/migrate.ts` entirely (TypeORM `migration:run` script in root `package.json` already does the work) vs. keep it as a wrapper that calls `pnpm migration:run` then prints the extension/hypertable status.

6. **Schema coverage validation.** Produce a one-page matrix (in this spec, Section 4) mapping every Drizzle table to its TypeORM migration source-of-truth, and flag any gaps. Validation already performed below; B's PR description carries the table.

7. **Update non-source references.**
   - `infra/docker-compose/init/postgres/01-init.sql` line 2 comment: "Tables are created by Drizzle migrations (drizzle-kit migrate)" → "Tables are created by TypeORM migrations (`pnpm migration:run`)".
   - Search `docs/` and `README.md` for residual "Drizzle" mentions (out of scope to fully rewrite docs; in scope to flag a punch-list).
   - Delete `apps/api/test/unit/schema-types.spec.ts` — its only purpose is asserting `pgTable` exports from the legacy Drizzle schemas. Equivalent assertions on TypeORM entities live in entity unit tests; no replacement needed.

### Out of scope (defer to later sub-projects)

- **`infrastructure/` rename to `libs/persistence`** — C's job.
- **`pnpm.overrides` block restructure / `@nestjs/typeorm` bump for Nest 11 compatibility** — E's job. B assumes E has already landed (per integration order) and uses whatever `@nestjs/typeorm` version E pins.
- **Splitting `observation.ingestion.ts`, `tweet-sync.service.ts`, `x-auth.service.ts`** — D's job. B only touches their _imports_ if a token symbol moves; no logic edits.
- **Linting the new repository class for the `no-private-methods-in-Injectable` rule** — A enforces this; B simply writes code that complies.
- **Dashboard / extension** — no Drizzle ever lived there.

---

## 3. Architecture

### Before (current)

```
apps/websocket-gateway/src/
├── db/
│   └── drizzle-db.service.ts        # Misnamed; uses raw `postgres` driver
└── auth/
    ├── auth.module.ts               # Providers: DrizzleDbService + ApiKeyResolver
    ├── api-key.resolver.ts          # Takes a duck-typed `db` arg
    └── auth-handshake.guard.ts

infrastructure/database/             # Legacy Drizzle tree (34 schemas + tokens + seeds)
infrastructure/src/database/         # TypeORM tree (38 entities + 7 migrations + data-source)
src/infrastructure/database/         # Older legacy Drizzle tree (16 schemas + .sql migrations + connection.ts)
drizzle.config.ts                    # Root, points at src/infrastructure/database/schema
scripts/migrate.ts                   # Mixes Drizzle migrator + TimescaleDB DDL + HNSW
```

### After (target)

```
apps/websocket-gateway/src/
└── auth/
    ├── auth.module.ts               # TypeOrmModule.forFeature([Collector]) + CollectorRepository + ApiKeyResolver
    ├── collector.repository.ts      # NEW — Injectable wrapping Repository<Collector>
    ├── api-key.resolver.ts          # Constructor type narrowed to CollectorRepository
    └── auth-handshake.guard.ts

infrastructure/src/database/         # TypeORM tree — sole source of truth
├── data-source.ts
├── entities/                        # 38 entities, unchanged
├── migrations/                      # 7 migrations, unchanged (validated against deletions)
└── tokens.ts                        # MOVED from infrastructure/database/tokens.ts; DRIZZLE_CONNECTION → POSTGRES_CONNECTION

# Deleted:
infrastructure/database/             # gone
src/infrastructure/                  # gone (entire top-level src/)
drizzle.config.ts                    # gone
apps/api/test/unit/schema-types.spec.ts  # gone
scripts/migrate.ts                   # gone OR rewritten — see Open Q1
```

### New repository class (NestJS standards compliant)

```typescript
// apps/websocket-gateway/src/auth/collector.repository.ts
import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Collector } from '@dissipate/infrastructure/database/entities/collector.entity';

export interface CollectorMeta {
  collectorId: string;
  tier: string;
  isActive: boolean;
}

@Injectable()
export class CollectorRepository {
  constructor(
    @InjectRepository(Collector)
    private readonly repo: Repository<Collector>
  ) {}

  async findActiveByKeyHash(hash: string): Promise<CollectorMeta | null> {
    const row = await this.repo.findOne({
      where: { apiKeyLookupHash: hash },
      select: ['collectorId', 'trustTier', 'active', 'deletedAt'],
    });
    if (!row) return null;
    const isActive = row.deletedAt === null && row.active === true;
    return { collectorId: row.collectorId, tier: row.trustTier, isActive };
  }
}
```

Notes:

- Single public method, no private methods → §Services rule satisfied.
- Single dependency (the TypeORM `Repository<Collector>`) → ≤3 deps rule satisfied.
- Class name matches file purpose (`CollectorRepository` not `CollectorRepositoryService`) → §Naming rule satisfied.
- Column references (`apiKeyLookupHash`, `trustTier`, `active`, `deletedAt`) must match the actual TS field names on `Collector` entity — verify during implementation by reading `infrastructure/src/database/entities/collector.entity.ts` rather than guessing from the SQL column names seen in the baseline migration.

---

## 4. Schema coverage validation (the core de-risking step)

The Drizzle removal is only safe if the 7 TypeORM migrations under `infrastructure/src/database/migrations/` already describe every table the Drizzle schemas claim to own. Result of direct comparison:

### Tables in `infrastructure/database/schema/*.schema.ts` (33 Drizzle tables)

| Drizzle table                               | Covered by TypeORM migration  | TypeORM entity                      |
| ------------------------------------------- | ----------------------------- | ----------------------------------- |
| `account_score_snapshots`                   | Baseline                      | `AccountScoreSnapshot`              |
| `accounts`                                  | Baseline                      | `Account`                           |
| `alerts`                                    | Baseline                      | `Alert`                             |
| `audit_log`                                 | Baseline                      | `AuditLog`                          |
| `campaign_analysis`                         | Baseline                      | `CampaignAnalysis`                  |
| `campaign_audit_log`                        | Baseline                      | `CampaignAuditLog`                  |
| `campaign_observations`                     | Baseline                      | `CampaignObservation`               |
| `campaigns`                                 | Baseline                      | `Campaign`                          |
| `collectors`                                | Baseline                      | `Collector`                         |
| `community_users`                           | Baseline                      | `CommunityUser`                     |
| `dashboard_users`                           | Baseline                      | `DashboardUser`                     |
| `deletion_audits`                           | Baseline                      | `DeletionAudit`                     |
| `dp_epsilon_ledger`                         | Baseline                      | `DpEpsilonLedger`                   |
| `edges`                                     | Baseline                      | `Edge`                              |
| `entities`                                  | Baseline                      | `EntityRecord`                      |
| `events` (Drizzle) → `events_log`           | Baseline + Hypertables        | `EventLog`                          |
| `feature_centroids`                         | Baseline                      | `FeatureCentroid`                   |
| `guardian_votes`                            | Baseline                      | `GuardianVote`                      |
| `layout_profiles`                           | Baseline                      | `LayoutProfile`                     |
| `model_snapshots`                           | Baseline                      | `ModelSnapshot`                     |
| `observation_annotations`                   | Baseline                      | `ObservationAnnotation`             |
| `observations`                              | Baseline + Hypertables        | `Observation`                       |
| `outbox`                                    | Baseline                      | `Outbox`                            |
| `push_notification_log`                     | Baseline                      | `PushNotificationLog`               |
| `radar_events`                              | Baseline                      | `RadarEvent`                        |
| `radar_watchlists`                          | Baseline                      | `RadarWatchlist`                    |
| `report_schedules` + `generated_reports`    | Baseline                      | `ReportSchedule`, `GeneratedReport` |
| `selector_configs`                          | Baseline                      | `SelectorConfig`                    |
| `shield_audit_events`                       | Baseline                      | `ShieldAuditEvent`                  |
| `trust_score_history`                       | Baseline                      | `TrustScoreHistory`                 |
| `user_graph`                                | Baseline                      | `UserGraph`                         |
| `user_subscriptions`                        | Baseline                      | `UserSubscription`                  |
| `enums.schema.ts` (no table, only `pgEnum`) | Baseline `CREATE TYPE` blocks | `entities/enums.ts`                 |

### Tables in `src/infrastructure/database/schema/*.schema.ts` (16 older Drizzle tables)

All overlap with the above, except two renames already covered by the TypeORM baseline:

- `deletion_log` (Drizzle) → **`deletion_audits`** (TypeORM, line 8 of Baseline migration extracts `CREATE TABLE "deletion_audits"…`). Entity: `DeletionAudit`.
- `model_versions` (Drizzle) → **`model_snapshots`** (TypeORM). Entity: `ModelSnapshot`.

### Tables in TypeORM not in any Drizzle schema (additive — no risk to deletion)

- `embeddings` (entity `Embedding`)
- `media_fingerprints` (entity `MediaFingerprint`)
- `llm_calls` (entity `LlmCall`)
- `cd_campaigns` (created by `1780486994500-CreateSqlFunctionsAndCdSchema.ts` — cross-database `cd` schema)
- `campaign_entities` + `entity_mentions` (entities `CampaignEntity`, `EntityMention`)

### `001_add_missing_columns.sql` (in `infrastructure/database/migrations/`)

To be inspected during implementation. If its columns are not already part of an existing TypeORM migration, fold them into a new dated migration **as part of B** before deleting the file. Do not skip this — that's the only file in the legacy tree that could carry uncaptured schema state.

### Conclusion

**No table-level coverage gap exists.** B is safe to delete the entire Drizzle schema tree once `001_add_missing_columns.sql` is verified. Column-level drift (a Drizzle column added after the last TypeORM baseline) is the only remaining risk and is covered by Open Question 2 below.

---

## 5. Failure-mode handling

| Failure mode                                                                                                                                                                     | Detection                                                                                   | Response                                                                                                                                                                                                           |
| -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `001_add_missing_columns.sql` introduces a column not in any TypeORM migration                                                                                                   | Manual diff during implementation; cross-check against `entities/*.ts` `@Column` decorators | Author a new dated TypeORM migration as the last step in B's PR; do not delete the `.sql` until the migration is committed.                                                                                        |
| `Collector` entity column names diverge from raw SQL field names assumed in the old `drizzle-db.service.ts` (`collector_id` vs `collectorId`, `trust_tier` vs `trustTier`, etc.) | TypeORM compile error on the new repository                                                 | Read `infrastructure/src/database/entities/collector.entity.ts` first; use the exact TS field names. No assumptions.                                                                                               |
| `ApiKeyResolver` test fixtures (passing a hand-rolled `db` stub) break after the duck-typed shape changes                                                                        | `pnpm --filter @dissipate/websocket-gateway test` red                                       | Update the test stub to match `findActiveByKeyHash`. Both call sites change in the same PR.                                                                                                                        |
| Two test files reference `DRIZZLE_CONNECTION` by name                                                                                                                            | `pnpm typecheck` red after rename                                                           | Rename in the same commit as the token symbol rename.                                                                                                                                                              |
| `@dissipate/infrastructure` import path resolution from `apps/websocket-gateway` (currently no such import in the gateway)                                                       | TypeScript path-mapping error                                                               | Add `@dissipate/infrastructure` as a dependency in `apps/websocket-gateway/package.json` (workspace dep `"workspace:*"`). Confirm `tsconfig.json` `paths` already covers it via root inheritance; if not, wire it. |
| `app.module.ts` for `websocket-gateway` doesn't currently have a TypeORM bootstrap                                                                                               | Runtime DI error on first `Repository<Collector>` injection                                 | Add `TypeOrmModule.forRootAsync({ useFactory })` reading `DATABASE_URL` from `loadAndValidateConfig()`. Use the same connection options as `apps/api` for consistency.                                             |

**No `eslint-disable` directives are added in B.** Unlike A's failure mode (sub-project A introduces them to land green), B's deletions remove code entirely — there's no code left to suppress lint on.

---

## 6. Verification

Done definition for sub-project B:

- [ ] `pnpm install` clean from fresh clone after B's PR is rebased onto A+E.
- [ ] `grep -r "drizzle" .` (excluding `node_modules`, `.git`, `.claude/worktrees`, `docs/audits/`, this spec) returns **zero matches**.
- [ ] `grep -r "from 'drizzle-orm" .` returns **zero matches**.
- [ ] `pnpm --filter @dissipate/websocket-gateway typecheck` exits 0.
- [ ] `pnpm --filter @dissipate/websocket-gateway test` exits 0 (existing unit + integration tests for `ApiKeyResolver`).
- [ ] `pnpm --filter @dissipate/websocket-gateway test:integration` exits 0 — the testcontainer-backed integration test must successfully resolve an API key end-to-end against a real Postgres with the TypeORM migrations applied.
- [ ] `pnpm typecheck` repo-wide exits 0 (subject to the pre-existing-typecheck-error caveat flagged in audit Section 6).
- [ ] `pnpm migration:show` lists the same 7 migrations and confirms none is pending.
- [ ] `infrastructure/database/` directory does not exist.
- [ ] `src/infrastructure/` directory does not exist.
- [ ] `drizzle.config.ts` does not exist at repo root.
- [ ] No `package.json` in the repo declares `drizzle-orm`, `drizzle-kit`, or `drizzle-zod` (re-check, since the user may have pulled them already; B's PR confirms removal).
- [ ] `apps/websocket-gateway/package.json` no longer declares `postgres`.
- [ ] `infra/docker-compose/init/postgres/01-init.sql` comment updated.
- [ ] PR description carries the Section 4 coverage table verbatim, so reviewers can audit it without re-running diffs.

Manual smoke verification (per global CLAUDE.md "verify don't assume" rule):

1. Boot `apps/websocket-gateway` against a local Postgres seeded with one collector row.
2. Connect via Socket.IO with a valid API key. Confirm `ApiKeyResolver.resolve` returns the expected `{ collectorId, tier }`.
3. Confirm `revoked:<collectorId>` Redis check still gates access.
4. Delete the collector row, restart, confirm resolution returns `null`.

---

## 7. Risks & rollback

| Risk                                                                                                         | Likelihood                                   | Mitigation                                                                                                                                                                                |
| ------------------------------------------------------------------------------------------------------------ | -------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Hidden runtime consumer of the legacy `getDb()`/`closeDb()` from `src/infrastructure/database/connection.ts` | Low — grep returned zero non-test references | If discovered post-merge, restore connection.ts on a hotfix branch and migrate the consumer in a follow-up PR. The file is small (32 LOC).                                                |
| `001_add_missing_columns.sql` carries columns not in TypeORM                                                 | Medium                                       | Handled in §5; new migration authored as part of B.                                                                                                                                       |
| Test container migration ordering changes the schema in a way that breaks `ApiKeyResolver`                   | Low                                          | `testcontainers` test boots a fresh DB per run; `pnpm migration:run` against it must succeed before the resolver test runs. Already the de facto setup in `apps/api`'s integration tests. |
| `@nestjs/typeorm` version mismatch between websocket-gateway and the rest of the workspace after E lands     | Medium                                       | B uses **only** the root `pnpm.overrides`-pinned version. No per-workspace version is added.                                                                                              |
| `tokens.ts` rename (`DRIZZLE_CONNECTION` → `POSTGRES_CONNECTION`) breaks more than the 2 test files          | Low                                          | grep already enumerated all references. Implementation step #1 re-runs the grep before renaming.                                                                                          |

**Rollback:** Per global CLAUDE.md, revert the single PR. Because B's changes are mostly deletions plus one new repository class, `git revert` restores the legacy state cleanly. The schema-coverage table (Section 4) is the rollback evidence — if a missing table is discovered, B's PR adds the migration _before_ deletion, so revert never leaves the DB underspecified.

---

## 8. Open questions inside B (user input needed before implementation)

In addition to audit Q1–Q4:

1. **Fate of `scripts/migrate.ts`:** delete entirely (preferred — `pnpm migration:run` is the standard path) vs. keep as a TimescaleDB-and-pgvector-post-step wrapper that runs after `migration:run`? Note that migrations `1780486994100-CreateHypertables.ts` and `1780486994200-CreateVectorIndexes.ts` already perform the equivalent of stages 2 and 3 from the script — the wrapper would be redundant. **Recommendation: delete.**
2. **Column-level diff strategy for `001_add_missing_columns.sql`:** read the file during implementation and (a) confirm all columns exist in current entities → just delete, OR (b) author a TypeORM migration to add the missing column(s) → fold into B's PR. **Recommendation: (a) with grep verification; escalate to (b) only if grep finds a gap.**
3. **Rename `DRIZZLE_CONNECTION` symbol vs. delete it entirely:** the symbol is currently only referenced by 2 test files (`stats.repository.spec.ts`, `observation-batch.e2e-spec.ts`). It is _not_ used by any runtime provider. Options: (a) rename to `POSTGRES_CONNECTION` and keep both test usages, or (b) delete the symbol and remove the references from the two test files (the tests can use `DataSource` directly). **Recommendation: (b) — fewer DI symbols is better, and the tests stand to gain by injecting `DataSource` straight.**
4. **`seed-campaign-metadata.sql` fate:** verify whether anything in CI or local dev runs it. If yes, port to a TypeORM seed under `infrastructure/src/database/seeds/`. If no, delete. **Decision deferred to implementation grep step — both outcomes are safe.**
5. **Documentation sweep:** the audit notes residual "Drizzle" mentions in docs. Should B's PR include the doc rewrites, or only the punch-list? **Recommendation: punch-list only — docs land in a separate non-blocking PR; B stays code-only.**

---

## 9. Out-of-scope confirmations

For clarity on what B does **not** do:

- B does not touch `apps/api`'s service layer (D's job).
- B does not rename `infrastructure/` → `libs/persistence` (C's job).
- B does not bump `@nestjs/typeorm` past the version E pins.
- B does not delete the empty `src/` directory itself (C cleans up).
- B does not retire the top-level `tests/unit/` or `tests/integration/` directories (C's job).
- B does not touch Python `services/`.
- B does not touch the Chrome `extension/`.
- B does not modify the existing 7 TypeORM migrations under `infrastructure/src/database/migrations/`. They are validated as-is.

---

## 10. Approval gate

Per brainstorming skill, this draft is presented for user review alongside specs A, C, D, E (fan-out per audit Section 6). The user must:

1. Confirm the integration order **A → E → B → C → D** is the merge ordering they want.
2. Approve the schema-coverage matrix in §4 as sufficient evidence to proceed with deletions (or request a deeper column-level diff).
3. Answer the 5 open questions in §8.
4. Approve or request changes to Sections 2–7.

On approval, this draft is renamed to remove the "(DRAFT)" suffix, committed, and the workflow proceeds to `superpowers:writing-plans` per the brainstorming skill terminal state. Implementation happens in an isolated git worktree on branch `refactor/drizzle-removal` off clean `main`.

---

## 11. Self-Review Patches (2026-06-04)

Cross-spec self-review surfaced gaps that B must own. The items below extend §2 (Scope — in scope).

### 11.1 Privacy-invariant CI workflow update (BLOCKER 2 resolution)

B's deletions remove four files referenced by `.github/workflows/privacy-invariant.yml`. B's PR MUST:

1. Update `.github/workflows/privacy-invariant.yml` so its steps invoke the post-B equivalents (root `scripts/privacy-checks/*.js` and the surviving TypeORM-based invariants).
2. Port `tests/privacy-invariant.test.ts` (Drizzle-based) to `infrastructure/src/database/privacy-invariant.spec.ts` (TypeORM-based) and update the CI step that runs it.
3. Verify the workflow runs green on the PR before merge.

Without these three steps, B leaves CI red and C explicitly refuses to fix it.

### 11.2 `db:seed:test` script disposition (resolves coordination gap with C)

The root `package.json` `db:seed:test` script references `src/infrastructure/database/seed/test-seed.ts` which B deletes. B's PR MUST:

- Delete the `db:seed:test` script from root `package.json`, OR
- Re-point it to a TypeORM-based seed at `infrastructure/src/database/seed/test-seed.ts` (which B must also create or migrate from the old path).

Pick **delete** unless an active workflow depends on it; document the choice in the implementation PR.

### 11.3 Tokens-file final destination (clarifies §2.2 with C's outcome)

The surviving `infrastructure/database/tokens.ts` moves to `infrastructure/src/database/tokens.ts` during B, then to `libs/persistence/src/database/tokens.ts` during C. B's spec acknowledges this two-hop path; consumers must update import paths during C, not B.

### 11.4 Scope expansion — `libs/common` rootDir crossings (from prep audit)

Discovered during prep-branch typecheck (audit Section 6 entry "2026-06-04 (re-sequence)"): `libs/common` fails `tsc` on three files reaching outside its `rootDir: "src"`:

- `libs/common/src/guards/jwt-auth.guard.ts` — imports `../../../../infrastructure/database/tokens` (legacy raw path; should use `@dissipate/infrastructure`-aliased import OR the alias rename per sub-project C)
- `libs/common/src/redis/redis.module.ts` — same pattern
- `libs/common/src/services/token.service.ts` — same pattern, plus `../../../domain/auth/jwt-payload.interface` (file lives OUTSIDE `libs/domain/src/`)

B owns these three import-path fixes because:
(a) They're the same "legacy raw paths into `infrastructure/database/*`" that B is already removing wholesale.
(b) Fixing them requires the post-B location of `tokens.ts` (`infrastructure/src/database/tokens.ts`) to exist.
(c) Pre-refactor agent verified the failure is PRE-EXISTING on `dc1da24`, so B inherits it explicitly.

Implementation order within B:

1. First land the existing B scope (move tokens.ts; delete schemas + Drizzle remnants).
2. Then update the three `libs/common` files to import from the new tokens location via the workspace package specifier `@dissipate/infrastructure` (or `@dissipate/persistence` once C renames — B uses the pre-C name).
3. Also relocate `libs/domain/auth/jwt-payload.interface.ts` → `libs/domain/src/auth/jwt-payload.interface.ts`. This is a single-file move; update `libs/common/src/services/token.service.ts` accordingly to import via `@dissipate/domain`.

Verification: `pnpm --filter @dissipate/common typecheck` exits 0 by end of B.
