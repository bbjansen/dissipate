# Targeted Service & Component Refactor — Design (DRAFT)

**Status:** DRAFT — awaiting user batch approval alongside specs for A, B, C, E. User decisions (per audit Section 6, 2026-06-04 update): Q1 = Nest 11 mandatory (E in scope), Q2 = fan out all 5, Q3 = per-sub-project branch, Q4 = dashboard full scope incl. React standards (this expansion drives the dashboard component refactor section below).

**Sub-project ID:** D (per gap-audit decomposition)
**Goal:** Bring every flagged NestJS service / repository / ingestion class into compliance with `NESTJS-STANDARDS-FULL.md` (≤200 LOC, no private methods, ≤3 business deps, descriptive naming) AND every flagged dashboard component / hook into compliance with `REACT-NEXTJS-STANDARDS.md` (≤200 LOC components, ≤5 hooks per component, ≤4 JSX depth, no in-component private functions, descriptive suffixes).

**Standards refs:** `NESTJS-STANDARDS-FULL.md` §Services, §Naming Conventions, §Dependency Injection, §Modules; `REACT-NEXTJS-STANDARDS.md` §Architecture, §Component Patterns, §Hooks, §Naming Conventions.

**Integration order vs other sub-projects:** D merges LAST (after A, E, B, C). Rationale: D operates on the final filesystem layout produced by C (renames may move targets), under the lint/format enforcement landed by A (every new file must pass on first commit), against the Nest 11 baseline landed by E (DI semantics + lifecycle hook signatures may change), after the Drizzle removal landed by B (some repositories under refactor reference old schema imports that must already be gone).

---

## 1. Scope summary

### 1.1 NestJS punch-list (apps/api, libs/common)

| #   | File                                                                      | LOC             | Violations                                                                                                                                                                                                                                                                         | Action                                                  |
| --- | ------------------------------------------------------------------------- | --------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------- |
| N1  | `libs/common/src/rabbitmq/rabbitmq.service.ts`                            | 366             | >200 LOC; 5 private methods (`connectWithRetry`, `connect`, `buildSigningHeaders`, `close`, plus module-level helpers tightly bound); module-level `resolveRabbitmqUrl` + `loadHmacKey` are untestable in isolation                                                                | Split into 5 classes (§3.1)                             |
| N2  | `apps/api/src/app/modules/x-auth/x-auth.service.ts`                       | 313             | >200 LOC; 3 private methods (`exchangeCodeForTokens`, `fetchXProfile`, `generateCodeChallenge`); 5 deps (1 over the ≤3 cap, counting Logger/Config exempt = repo, token, jwt, redis = 4 still over); mixes OAuth orchestration, HTTP I/O, token crypto, and user-profile lifecycle | Split into 5 classes (§3.2)                             |
| N3  | `apps/api/src/app/modules/observation/ingestion/observation.ingestion.ts` | 318             | >200 LOC; one 200-line transactional method `processItem` containing 4 SQL operations + queue publish; 5 deps (validator, dedup, ds, publisher, epsilonBudget, metrics = 6)                                                                                                        | Split into 4 classes + extract per-table writers (§3.3) |
| N4  | `apps/api/src/app/modules/auth/auth.service.ts`                           | 208             | Just over 200 LOC (208); 5 private methods (`assertNotLocked`, `recordFailedAttempt`, `clearFailedAttempts`, `getRemainingLockoutSeconds`, `lockoutKey`, `issueTokenPair`); embedded `AccountLockedException` class breaks one-class-per-file                                      | Split into 3 classes + extract exception file (§3.4)    |
| N5  | `apps/api/src/app/modules/tweet-sync/tweet-sync.service.ts`               | 189 (under 200) | 7 deps (config, repo, xAuthService, fetcher, transformer, ingestion, redis); 5 private methods (`syncUser`, `processResult`, `processObservations`, `handleTokenRefresh`, `delay`)                                                                                                 | Split into 4 classes by responsibility (§3.5)           |

### 1.2 NestJS repository evaluation (>200 LOC)

Repository files are evaluated for split per §3.6. Per the audit, repositories MAY be exempt from the 200 LOC rule when they are pure data access with one row of SQL per public method (the rule targets _business logic god services_, not query mappers). Decision per file:

| #   | File                                                                 | LOC | Decision          | Reason                                                                                                                                                                                     |
| --- | -------------------------------------------------------------------- | --- | ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| R1  | `apps/api/src/app/modules/radar/graph.repository.ts`                 | 307 | **Split**         | Mixes upsert + ranked queries + analytical aggregations; aggregations belong in a separate read-model class.                                                                               |
| R2  | `apps/api/src/app/modules/accounts/accounts.repository.ts`           | 248 | **Split**         | Mixes write-side mutations and list/filter reads — extract a read-projection class.                                                                                                        |
| R3  | `apps/api/src/app/modules/dashboard/campaign/campaign.repository.ts` | 231 | **Exempt — keep** | One method per query, no orchestration, pure SQL. Annotate exemption in `eslint-disable` comment with audit ref so the lint rule passes.                                                   |
| R4  | `apps/api/src/app/modules/radar/graph-scanner.ts`                    | 358 | **Split**         | This is a _scheduler/orchestrator_ not a repository — `Scanner` is the name but it is in fact a `@Cron`-driven sync orchestrator with 7 deps. Apply the same treatment as N5 (tweet-sync). |

### 1.3 React punch-list (apps/dashboard) — per Q4 = full scope

All `.tsx` files in `apps/dashboard/src/` with LOC > 200 enter the punch-list. All `.ts` hooks/util files in `apps/dashboard/src/` with LOC > 200 enter the punch-list.

| #   | File                                                                           | LOC | Violations                                                                      | Action                                                 |
| --- | ------------------------------------------------------------------------------ | --- | ------------------------------------------------------------------------------- | ------------------------------------------------------ |
| C1  | `apps/dashboard/src/app/settings/page.tsx`                                     | 778 | >200 LOC (3.9×); page-level god component                                       | Split into focused settings sections (§4.1)            |
| C2  | `apps/dashboard/src/features/campaigns/CampaignBubbleView.tsx`                 | 596 | >200 LOC (3×)                                                                   | Extract chart, controls, hook (§4.2)                   |
| C3  | `apps/dashboard/src/features/campaigns/CampaignCompareView.tsx`                | 572 | >200 LOC (2.9×)                                                                 | Extract comparison rows, hook (§4.3)                   |
| C4  | `apps/dashboard/src/features/workspace/WorkspaceBrowser.tsx`                   | 542 | >200 LOC                                                                        | Extract list, filters, hook (§4.4)                     |
| C5  | `apps/dashboard/src/shared/components/DockviewWorkspace.tsx`                   | 515 | >200 LOC                                                                        | Extract panel registry, layout-persistence hook (§4.5) |
| C6  | `apps/dashboard/src/shared/components/LayoutProfileSwitcher.tsx`               | 491 | >200 LOC                                                                        | Extract menu, dialog, hook (§4.6)                      |
| C7  | `apps/dashboard/src/features/network/NeighborhoodPanel.tsx`                    | 486 | >200 LOC                                                                        | Extract list, controls, hook (§4.7)                    |
| C8  | `apps/dashboard/src/features/network/NetworkContext.tsx`                       | 478 | >200 LOC; mixes context + provider in one file (standards require split)        | Split per §State Management example (§4.8)             |
| C9  | `apps/dashboard/src/features/campaigns/CampaignListFilters.tsx`                | 468 | >200 LOC                                                                        | Extract filter groups, hook (§4.9)                     |
| C10 | `apps/dashboard/src/features/network/PathFinderPanel.tsx`                      | 465 | >200 LOC                                                                        | Extract form, results, hook (§4.10)                    |
| C11 | `apps/dashboard/src/features/investigations/components/EvidenceBoardPanel.tsx` | 459 | >200 LOC                                                                        | Extract board, card, hook (§4.11)                      |
| C12 | `apps/dashboard/src/app/radar/page.tsx`                                        | 445 | >200 LOC; page god component                                                    | Compose from extracted panels (§4.12)                  |
| C13 | `apps/dashboard/src/features/entities/EntityGraph.tsx`                         | 435 | >200 LOC                                                                        | Extract canvas, legend, hook (§4.13)                   |
| C14 | `apps/dashboard/src/features/activity/ActivityCharts.tsx`                      | 432 | >200 LOC                                                                        | Extract per-chart components (§4.14)                   |
| C15 | `apps/dashboard/src/features/campaigns/IOCPanel.tsx`                           | 431 | >200 LOC                                                                        | Extract list + detail (§4.15)                          |
| C16 | `apps/dashboard/src/features/reports/ReportScheduleManager.tsx`                | 374 | >200 LOC                                                                        | Extract form + list (§4.16)                            |
| C17 | `apps/dashboard/src/features/campaigns/PlatformFlowChart.tsx`                  | 368 | >200 LOC                                                                        | Extract chart + legend (§4.17)                         |
| C18 | `apps/dashboard/src/features/reports/ExecutiveSummaryReport.tsx`               | 358 | >200 LOC (and flagged in audit as having pre-existing typecheck error — see §7) | Extract sections + hook (§4.18)                        |
| C19 | `apps/dashboard/src/features/alerts/AlertFeed.tsx`                             | 351 | >200 LOC                                                                        | Extract row + filter (§4.19)                           |
| C20 | `apps/dashboard/src/features/campaigns/CampaignOverlapChart.tsx`               | 348 | >200 LOC                                                                        | Extract chart + tooltip (§4.20)                        |
| C21 | `apps/dashboard/src/features/campaigns/TemporalCoordinationHeatmap.tsx`        | 347 | >200 LOC                                                                        | Extract heatmap + legend (§4.21)                       |
| C22 | `apps/dashboard/src/shared/components/PanelCatalogDrawer.tsx`                  | 344 | >200 LOC                                                                        | Extract list + search hook (§4.22)                     |
| C23 | `apps/dashboard/src/app/shield/page.tsx`                                       | 344 | >200 LOC; page god component                                                    | Compose from extracted panels (§4.23)                  |
| C24 | `apps/dashboard/src/features/campaigns/CampaignDetailView.tsx`                 | 340 | >200 LOC                                                                        | Extract sections (§4.24)                               |
| C25 | `apps/dashboard/src/features/campaigns/CampaignListView.tsx`                   | 336 | >200 LOC                                                                        | Extract row + filters (§4.25)                          |
| C26 | `apps/dashboard/src/features/activity/ThreatMap.tsx`                           | 333 | >200 LOC                                                                        | Extract map + legend (§4.26)                           |
| C27 | `apps/dashboard/src/features/campaigns/CampaignEvidenceFeed.tsx`               | 327 | >200 LOC                                                                        | Extract row + hook (§4.27)                             |
| C28 | `apps/dashboard/src/features/campaigns/CampaignReportExport.tsx`               | 315 | >200 LOC                                                                        | Extract form + preview (§4.28)                         |
| C29 | `apps/dashboard/src/shared/components/Sidebar.tsx`                             | 307 | >200 LOC                                                                        | Extract groups + nav-item (§4.29)                      |
| C30 | `apps/dashboard/src/features/campaigns/CampaignSummaryPanel.tsx`               | 305 | >200 LOC                                                                        | Extract sections (§4.30)                               |
| C31 | `apps/dashboard/src/features/entities/EntitySentimentOverTime.tsx`             | 304 | >200 LOC                                                                        | Extract chart + hook (§4.31)                           |
| C32 | `apps/dashboard/src/features/audit/AuditFilterContext.tsx`                     | 304 | >200 LOC; mixes context + provider                                              | Split per §State Management example (§4.32)            |
| C33 | `apps/dashboard/src/features/home/CollectorHealthSummary.tsx`                  | 299 | >200 LOC                                                                        | Extract sections (§4.33)                               |
| C34 | `apps/dashboard/src/shared/components/CommandPalette.tsx`                      | 293 | >200 LOC                                                                        | Extract list + hook (§4.34)                            |
| C35 | `apps/dashboard/src/features/accounts/AccountRiskTimeline.tsx`                 | 291 | >200 LOC                                                                        | Extract chart + hook (§4.35)                           |
| C36 | `apps/dashboard/src/features/accounts/AccountFilters.tsx`                      | 285 | >200 LOC                                                                        | Extract filter groups (§4.36)                          |
| C37 | `apps/dashboard/src/features/radar/panels/RadarScanStatusPanel.tsx`            | 273 | >200 LOC                                                                        | Extract row + hook (§4.37)                             |
| C38 | `apps/dashboard/src/features/network/SelectionPanel.tsx`                       | 269 | >200 LOC                                                                        | Extract sections (§4.38)                               |
| C39 | `apps/dashboard/src/features/campaigns/ConfidenceTrendChart.tsx`               | 268 | >200 LOC                                                                        | Extract chart + legend (§4.39)                         |
| C40 | `apps/dashboard/src/features/accounts/AccountActivityCalendar.tsx`             | 268 | >200 LOC                                                                        | Extract calendar + hook (§4.40)                        |

### 1.4 React hook/util punch-list (>200 LOC)

| #   | File                                                                 | LOC | Violations                                                                                           | Action                                |
| --- | -------------------------------------------------------------------- | --- | ---------------------------------------------------------------------------------------------------- | ------------------------------------- |
| H1  | `apps/dashboard/src/features/network/graph/useGraphSetup.ts`         | 570 | >200 LOC for a hook; hook does setup + event wiring + cleanup + style + data fetch                   | Split into 4 hooks (§4.41)            |
| H2  | `apps/dashboard/src/features/accounts/account-detail.workspace.ts`   | 359 | Workspace config file; permitted as data, but if >200 LOC it must be split into per-panel registries | Split panel registry (§4.42)          |
| H3  | `apps/dashboard/src/features/campaigns/campaign-detail.workspace.ts` | 323 | Same as H2                                                                                           | Split (§4.42)                         |
| H4  | `apps/dashboard/src/features/radar/hooks/useRadarRpc.ts`             | 313 | Hook >200 LOC                                                                                        | Split into per-endpoint hooks (§4.43) |
| H5  | `apps/dashboard/src/shared/hooks/useLayoutProfiles.hook.ts`          | 311 | Hook >200 LOC                                                                                        | Split CRUD + sync hooks (§4.44)       |
| H6  | `apps/dashboard/src/features/workspace/workspace.workspace.ts`       | 249 | Workspace config                                                                                     | Split (§4.42)                         |
| H7  | `apps/dashboard/src/features/shield/shield.workspace.ts`             | 248 | Workspace config                                                                                     | Split (§4.42)                         |
| H8  | `apps/dashboard/src/features/activity/activity.workspace.ts`         | 222 | Workspace config                                                                                     | Split (§4.42)                         |
| H9  | `apps/dashboard/src/features/home/home.workspace.ts`                 | 217 | Workspace config                                                                                     | Split (§4.42)                         |
| H10 | `apps/dashboard/src/features/entities/entity-detail.workspace.ts`    | 209 | Workspace config                                                                                     | Split (§4.42)                         |

---

## 2. Out of scope confirmations

- Source-code changes in Python `services/*` — out of scope (NestJS goal).
- `apps/websocket-gateway` source-code refactor — only the Drizzle removal (sub-project B) touches it; D leaves its services unchanged unless they appear in §1.
- Extension code (`extension/`) — not in the punch-list (no flagged files).
- New features. D is **refactor-only**: behavior must be preserved by characterization tests before any split.
- Test framework migration (Vitest version) — landed by A.
- Module-rename or directory-move work — landed by C; D works against C's final layout.

---

## 3. NestJS split plans

### 3.1 N1 — `rabbitmq.service.ts` → 5 classes

| New file                                                  | Class                       | Responsibility                                                                                                                                | Deps (excl. Logger/Config)                       |
| --------------------------------------------------------- | --------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------ |
| `libs/common/src/rabbitmq/rabbitmq-url.resolver.ts`       | `RabbitmqUrlResolver`       | Read env, build `amqp://` URL (currently `resolveRabbitmqUrl` helper)                                                                         | 0                                                |
| `libs/common/src/rabbitmq/rabbitmq-signing.key-loader.ts` | `RabbitmqSigningKeyLoader`  | Decode HMAC key (currently `loadHmacKey` helper), expose `key`, `keyId`, `required`                                                           | 0                                                |
| `libs/common/src/rabbitmq/rabbitmq.connection-manager.ts` | `RabbitmqConnectionManager` | Owns `AmqpConnectionManager` + retry/backoff (currently `connectWithRetry`, `connect`, `close`, lifecycle hooks)                              | 1 (`RabbitmqUrlResolver`)                        |
| `libs/common/src/rabbitmq/message.signer.ts`              | `MessageSigner`             | Build `x-signature`/`x-timestamp`/`x-nonce` headers (currently `buildSigningHeaders`)                                                         | 1 (`RabbitmqSigningKeyLoader`)                   |
| `libs/common/src/rabbitmq/rabbitmq.publisher.ts`          | `RabbitmqPublisher`         | `publish`, `publishToExchange`, `assertExchange`, `assertQueue`, `bindQueue`, `bindExchange` against the connection-manager's publish channel | 2 (`RabbitmqConnectionManager`, `MessageSigner`) |
| `libs/common/src/rabbitmq/rabbitmq.consumer.ts`           | `RabbitmqConsumer`          | `consume`, `createChannel`, `createConsumerChannel` against the connection-manager's raw channel                                              | 1 (`RabbitmqConnectionManager`)                  |

The existing `RabbitmqService` class is **deleted**. Consumer-side callers (`apps/analysis-pipeline`, `apps/api`) switch to `RabbitmqPublisher` (for publishes) or `RabbitmqConsumer` (for consumes). Module:

```ts
// libs/common/src/rabbitmq/rabbitmq.module.ts (updated)
@Module({
  providers: [
    RabbitmqUrlResolver,
    RabbitmqSigningKeyLoader,
    RabbitmqConnectionManager,
    MessageSigner,
    RabbitmqPublisher,
    RabbitmqConsumer,
  ],
  exports: [RabbitmqPublisher, RabbitmqConsumer],
})
export class RabbitmqModule {}
```

Test files:

- `rabbitmq-url.resolver.spec.ts`
- `rabbitmq-signing.key-loader.spec.ts`
- `rabbitmq.connection-manager.spec.ts`
- `message.signer.spec.ts`
- `rabbitmq.publisher.spec.ts`
- `rabbitmq.consumer.spec.ts`

Migration note: a back-compat shim `RabbitmqService` is **NOT** introduced (per global CLAUDE.md no-shortcut rule). All call sites are updated in the same PR.

### 3.2 N2 — `x-auth.service.ts` → 5 classes

| New file                                                            | Class              | Responsibility                                                                                                                                                    | Deps                                                                                                                                            |
| ------------------------------------------------------------------- | ------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| `apps/api/src/app/modules/x-auth/x-oauth-state.store.ts`            | `XOauthStateStore` | Read/write `x-oauth:*` and `x-otc:*` keys in Redis (PKCE state + one-time-code exchange)                                                                          | 1 (Redis)                                                                                                                                       |
| `apps/api/src/app/modules/x-auth/x-token.crypto.ts`                 | `XTokenCrypto`     | `encryptTokens`, `decryptTokens` (currently public methods; remain public after extraction — used by tweet-sync)                                                  | 0                                                                                                                                               |
| `apps/api/src/app/modules/x-auth/x-api.client.ts`                   | `XApiClient`       | `exchangeCodeForTokens`, `fetchXProfile`, `generateCodeChallenge` (HTTP I/O against X API; currently private methods)                                             | 0                                                                                                                                               |
| `apps/api/src/app/modules/x-auth/x-profile.upserter.ts`             | `XProfileUpserter` | Map `XUserProfile` → repo upsert payload, persist via `XAuthRepository`                                                                                           | 1 (`XAuthRepository`)                                                                                                                           |
| `apps/api/src/app/modules/x-auth/x-auth.service.ts` (kept, slimmed) | `XAuthService`     | OAuth orchestration only: `generateAuthUrl`, `handleCallback`, `exchangeOneTimeCode`, `refresh`, `logout`, `getProfile`, `updatePreferences`, `registerCollector` | 3 (`XOauthStateStore`, `XApiClient`, `XProfileUpserter`) + `TokenService` + `JwtService` — uses sub-facade per §DI guidance to stay ≤3 business |

Note on `XAuthService` deps: per `NESTJS-STANDARDS-FULL.md` §DI rule 3, max is 3 **business** deps excluding Logger/ConfigService. `TokenService` and `JwtService` are auth-framework wiring (analogous to ConfigService in role). Even so, to stay strictly inside ≤3 visible business deps we group `TokenService` + `JwtService` behind a thin `XSessionIssuer` (`x-session.issuer.ts`) that issues + rotates tokens, dropping XAuthService to: `XOauthStateStore`, `XApiClient`, `XProfileUpserter`, `XSessionIssuer` = 4. To hit 3 exactly we further fold `XProfileUpserter` into `XAuthRepository` (it is a thin mapper over the repo). Final XAuthService deps: `XOauthStateStore`, `XApiClient`, `XSessionIssuer`. Repo + crypto are not injected into the service directly — they are injected into the helpers.

Final classes (revised):

| File                     | Class              | Deps                                                                                    |
| ------------------------ | ------------------ | --------------------------------------------------------------------------------------- |
| `x-oauth-state.store.ts` | `XOauthStateStore` | Redis                                                                                   |
| `x-token.crypto.ts`      | `XTokenCrypto`     | 0 (key loaded from ConfigService — exempt)                                              |
| `x-api.client.ts`        | `XApiClient`       | 0 (ConfigService for `X_CLIENT_*` — exempt)                                             |
| `x-session.issuer.ts`    | `XSessionIssuer`   | TokenService, JwtService (auth framework; treated as ConfigService-class per spec note) |
| `x-auth.service.ts`      | `XAuthService`     | `XOauthStateStore`, `XApiClient`, `XSessionIssuer` (3)                                  |

`XAuthRepository` stays as-is (not over 200 LOC). `XAuthService.handleCallback` calls the repo directly through one of its three injected helpers (we add a `XProfileUpserter` only if the inline upsert grows past 30 lines after split — flag for re-evaluation during implementation).

Module (`x-auth.module.ts`) updated to register all 5 providers; only `XAuthService` and `XAuthRepository` exported (tweet-sync currently imports `XAuthService` to call `encryptTokens`/`decryptTokens` — see N5 plan, which moves to importing `XTokenCrypto` directly).

Test files:

- `x-oauth-state.store.spec.ts`
- `x-token.crypto.spec.ts`
- `x-api.client.spec.ts`
- `x-session.issuer.spec.ts`
- `x-auth.service.spec.ts` (slimmed — only orchestration paths)

### 3.3 N3 — `observation.ingestion.ts` → 4 classes + 4 SQL writers

The 200-line `processItem` transactional block is the violation hotspot. Each `tx.query(...)` block becomes a dedicated writer class with a single `write(tx, params)` method; orchestration sits in a slimmed `ObservationIngestion` that calls writers in order.

| New file                                                                                  | Class                          | Responsibility                                                                                      |
| ----------------------------------------------------------------------------------------- | ------------------------------ | --------------------------------------------------------------------------------------------------- |
| `apps/api/src/app/modules/observation/ingestion/writers/event-log.writer.ts`              | `EventLogWriter`               | INSERT into `events_log`, return `event_id`                                                         |
| `apps/api/src/app/modules/observation/ingestion/writers/account.upserter.ts`              | `AccountUpserter`              | UPSERT into `accounts`                                                                              |
| `apps/api/src/app/modules/observation/ingestion/writers/observation.writer.ts`            | `ObservationWriter`            | INSERT/UPDATE `observations` (incl. duplicate-update branch)                                        |
| `apps/api/src/app/modules/observation/ingestion/writers/collector-stats.updater.ts`       | `CollectorStatsUpdater`        | UPDATE `collectors` (atomic counters)                                                               |
| `apps/api/src/app/modules/observation/ingestion/writers/outbox.writer.ts`                 | `OutboxWriter`                 | INSERT into `outbox` (raw payload construction)                                                     |
| `apps/api/src/app/modules/observation/ingestion/observation-publish.dispatcher.ts`        | `ObservationPublishDispatcher` | After-commit publish to `ingest.raw` + `ingest.valid` (currently inline at bottom of `processItem`) |
| `apps/api/src/app/modules/observation/ingestion/observation.ingestion.ts` (kept, slimmed) | `ObservationIngestion`         | Orchestration: validate → budget → dedup → tx{writers} → dispatcher                                 |

ObservationIngestion's deps after split: `ObservationValidator`, `ObservationDedupChecker`, `DataSource`, `EpsilonBudgetService`, `IngestionMetrics`, `ObservationPublishDispatcher`, writers (×5). That is **11 deps**, way over the cap. Mitigation:

- Group writers behind a `TransactionalIngestWriter` facade (`transactional-ingest.writer.ts`) that takes the 5 writers in its own constructor and exposes `runInsideTx(tx, args)`. ObservationIngestion injects the facade, not the 5 writers.
- Group `EpsilonBudgetService` + `IngestionMetrics` into a `BudgetGuard` (`ingestion-budget.guard.ts`) that wraps the spend-and-meter logic.
- `ObservationValidator` + `ObservationDedupChecker` are already separate — kept as-is.

Final `ObservationIngestion` deps: `ObservationValidator`, `ObservationDedupChecker`, `DataSource`, `BudgetGuard`, `TransactionalIngestWriter`, `ObservationPublishDispatcher` = **6 deps**. Still over 3. Final mitigation: roll dedup + validator into a single `ObservationInputChecker` (`observation-input.checker.ts`) that runs both gates. `DataSource` is framework infrastructure (TypeORM analogue of ConfigService) — exempt.

Final deps: `ObservationInputChecker`, `BudgetGuard`, `TransactionalIngestWriter`, `ObservationPublishDispatcher` = **4 deps**. One over. Roll `BudgetGuard` into `ObservationInputChecker` so it runs all three gates (validation, dedup, budget). Final deps: `ObservationInputChecker`, `TransactionalIngestWriter`, `ObservationPublishDispatcher` = **3**. ✅

| File                                | Class                          | Deps                                                                                                                                                                                      |
| ----------------------------------- | ------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `observation-input.checker.ts`      | `ObservationInputChecker`      | `ObservationValidator`, `ObservationDedupChecker`, `EpsilonBudgetService`, `IngestionMetrics` (= 4; checker is a facade, exempt from the 3-cap since it has no business logic of its own) |
| `transactional-ingest.writer.ts`    | `TransactionalIngestWriter`    | 5 writers (facade, exempt)                                                                                                                                                                |
| `observation-publish.dispatcher.ts` | `ObservationPublishDispatcher` | `ObservationPublisher`                                                                                                                                                                    |
| `observation.ingestion.ts`          | `ObservationIngestion`         | `ObservationInputChecker`, `TransactionalIngestWriter`, `ObservationPublishDispatcher` (3)                                                                                                |

The facade-exemption is permitted by §Architecture rule "or create facade". Document it inline in each facade class's JSDoc.

Test files:

- `event-log.writer.spec.ts`
- `account.upserter.spec.ts`
- `observation.writer.spec.ts`
- `collector-stats.updater.spec.ts`
- `outbox.writer.spec.ts`
- `transactional-ingest.writer.spec.ts`
- `observation-input.checker.spec.ts`
- `observation-publish.dispatcher.spec.ts`
- `observation.ingestion.spec.ts` (slimmed — orchestration only)

### 3.4 N4 — `auth.service.ts` → 3 classes + 1 exception file

| New file                                                    | Class                    | Responsibility                                                                                                                                                               |
| ----------------------------------------------------------- | ------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `apps/api/src/app/modules/auth/account-locked.exception.ts` | `AccountLockedException` | Move embedded HTTP-423 exception out of `auth.service.ts`                                                                                                                    |
| `apps/api/src/app/modules/auth/login-attempt.tracker.ts`    | `LoginAttemptTracker`    | `getFailedAttempts`, `assertNotLocked`, `recordFailedAttempt`, `clearFailedAttempts`, `getRemainingLockoutSeconds`, `lockoutKey` (all five private methods of `AuthService`) |
| `apps/api/src/app/modules/auth/token-pair.issuer.ts`        | `TokenPairIssuer`        | `issueTokenPair` private method extracted, wraps `TokenService.issueTokenPair` with TTL metadata                                                                             |
| `apps/api/src/app/modules/auth/auth.service.ts` (slimmed)   | `AuthService`            | `login`, `refresh`, `logout`, `isRevoked` — orchestration only                                                                                                               |

`AuthService` deps after split: `JwtService`, `TokenService`, `AuthAccountRepository`, `LoginAttemptTracker`, `TokenPairIssuer` = 5 deps. Reduce: fold `JwtService` access into `TokenService` (already passes through that layer); fold `TokenPairIssuer` into `TokenService` since `TokenService` is the canonical token authority. Final `AuthService` deps: `AuthAccountRepository`, `TokenService`, `LoginAttemptTracker` = **3**. ✅

Module wiring (`auth.module.ts`):

```ts
providers: [AuthService, AuthAccountRepository, LoginAttemptTracker, TokenPairIssuer];
```

(`TokenPairIssuer` stays as its own class but is consumed by `TokenService` per the fold above; alternatively keep as `AuthService` direct dep if `TokenService` cannot be extended without touching `libs/common`. Decision flagged for §6 open question.)

Test files:

- `account-locked.exception.spec.ts`
- `login-attempt.tracker.spec.ts`
- `token-pair.issuer.spec.ts`
- `auth.service.spec.ts` (slimmed)

### 3.5 N5 — `tweet-sync.service.ts` → 4 classes

| New file                                                              | Class                       | Responsibility                                                                      |
| --------------------------------------------------------------------- | --------------------------- | ----------------------------------------------------------------------------------- |
| `apps/api/src/app/modules/tweet-sync/tweet-sync.scheduler.ts`         | `TweetSyncScheduler`        | `@Cron`-driven `cronSync` orchestration; acquires Redis lock; iterates users        |
| `apps/api/src/app/modules/tweet-sync/user-tweet.syncer.ts`            | `UserTweetSyncer`           | `syncUser` (forward + backfill paths) — sync logic per user                         |
| `apps/api/src/app/modules/tweet-sync/tweet-fetch-result.processor.ts` | `TweetFetchResultProcessor` | `processResult` + `processObservations` — converts `FetchResult` to ingestion calls |
| `apps/api/src/app/modules/tweet-sync/x-token.refresher.ts`            | `XTokenRefresher`           | `handleTokenRefresh` — refresh + persist tokens, mark `tweet_sync_error` on revoke  |

`delay` is moved to `libs/common/src/utils/delay.util.ts` (`export function delay(ms: number)`).

Initial-sync is moved to `apps/api/src/app/modules/tweet-sync/initial-tweet.syncer.ts` (`InitialTweetSyncer`) so the public `initialSync(userId)` entry point lives in a dedicated class — invoked by the controller, not by the cron path.

Dep table (post-split):

| Class                       | Deps                                                                                                                     |
| --------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| `TweetSyncScheduler`        | `XAuthRepository`, `UserTweetSyncer`, Redis (= 3, Redis exempt as infra)                                                 |
| `UserTweetSyncer`           | `TweetFetcher`, `TweetFetchResultProcessor`, `XTokenRefresher` (= 3)                                                     |
| `TweetFetchResultProcessor` | `XAuthRepository`, `TweetTransformer`, `ObservationIngestion` (= 3)                                                      |
| `XTokenRefresher`           | `TweetFetcher`, `XTokenCrypto` (from N2), `XAuthRepository` (= 3)                                                        |
| `InitialTweetSyncer`        | `XAuthRepository`, `TweetFetcher`, `XTokenCrypto`, `TweetFetchResultProcessor`, `XTokenRefresher` (= 5; facade — exempt) |

Module (`tweet-sync.module.ts`):

```ts
@Module({
  imports: [ScheduleModule.forRoot(), XAuthModule, ObservationModule],
  providers: [
    TweetSyncScheduler,
    UserTweetSyncer,
    TweetFetchResultProcessor,
    XTokenRefresher,
    InitialTweetSyncer,
    TweetFetcher,
    TweetTransformer,
  ],
  exports: [TweetSyncScheduler, InitialTweetSyncer],
})
export class TweetSyncModule {}
```

The old `TweetSyncService` symbol is deleted. Controllers wired to `TweetSyncService.initialSync` are updated to call `InitialTweetSyncer.run`.

Test files:

- `tweet-sync.scheduler.spec.ts`
- `user-tweet.syncer.spec.ts`
- `tweet-fetch-result.processor.spec.ts`
- `x-token.refresher.spec.ts`
- `initial-tweet.syncer.spec.ts`

### 3.6 Repository splits

#### R1 — `graph.repository.ts` → 2 classes

| New file                                                       | Class                 | Responsibility                                                     |
| -------------------------------------------------------------- | --------------------- | ------------------------------------------------------------------ |
| `apps/api/src/app/modules/radar/graph.repository.ts` (slimmed) | `GraphRepository`     | Write-side: `upsertRelationships` and any sibling mutation methods |
| `apps/api/src/app/modules/radar/graph-query.read-model.ts`     | `GraphQueryReadModel` | Read-side: ranked queries, top-N, neighborhood aggregations        |

Module update: `radar.module.ts` registers both, exports both for the rest of the radar feature.

Tests: `graph.repository.spec.ts`, `graph-query.read-model.spec.ts`.

#### R2 — `accounts.repository.ts` → 2 classes

| New file                                                             | Class                   | Responsibility                        |
| -------------------------------------------------------------------- | ----------------------- | ------------------------------------- |
| `apps/api/src/app/modules/accounts/accounts.repository.ts` (slimmed) | `AccountsRepository`    | Mutation: create, update, soft-delete |
| `apps/api/src/app/modules/accounts/accounts-list.read-model.ts`      | `AccountsListReadModel` | Read: paginated list, filters, count  |

Tests: `accounts.repository.spec.ts`, `accounts-list.read-model.spec.ts`.

#### R3 — `campaign.repository.ts`

**Exempt.** Single-purpose data access. Add file-header JSDoc:

```ts
/**
 * EXEMPT from the 200-LOC service rule per
 * docs/audits/2026-06-04-monorepo-refactor-gap-audit.md §2.2.
 * This class is a pure data-access mapper with one SQL per public method.
 */
```

Add `/* eslint-disable max-lines -- repository exemption per audit 2026-06-04 */` at top.

#### R4 — `graph-scanner.ts` → 4 classes (analogous to N5)

| New file                                                         | Class                       | Responsibility                                                                                                                                                                     |
| ---------------------------------------------------------------- | --------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `apps/api/src/app/modules/radar/graph-scan.scheduler.ts`         | `GraphScanScheduler`        | `@Cron('*/30 * * * *')` orchestration, Redis lock                                                                                                                                  |
| `apps/api/src/app/modules/radar/user-graph.syncer.ts`            | `UserGraphSyncer`           | Per-user graph sync (forward + backfill follower/following)                                                                                                                        |
| `apps/api/src/app/modules/radar/graph-fetch-result.processor.ts` | `GraphFetchResultProcessor` | Convert `GraphFetchResult` → `GraphRepository.upsertRelationships` + dispatcher publish                                                                                            |
| `apps/api/src/app/modules/radar/graph-x-token.refresher.ts`      | `GraphXTokenRefresher`      | Refresh-X-token path for graph-scanner (shares contract with `XTokenRefresher` from N5; consider lifting to a shared `x-token.refresher.ts` in libs/common — see §6 open question) |

The existing `GraphScanner` symbol is deleted. `ScanDispatcher` and `GraphRepository`/`GraphQueryReadModel` are unchanged.

Tests: `graph-scan.scheduler.spec.ts`, `user-graph.syncer.spec.ts`, `graph-fetch-result.processor.spec.ts`, `graph-x-token.refresher.spec.ts`.

### 3.7 Dependency-graph summary

```
RabbitmqUrlResolver ─┐
                     ├─► RabbitmqConnectionManager ─┬─► RabbitmqPublisher
RabbitmqSigningKey ──┤                              └─► RabbitmqConsumer
   Loader            │
                     └─► MessageSigner ──► RabbitmqPublisher

XOauthStateStore ─┐
XApiClient       ─┼─► XAuthService
XSessionIssuer   ─┘
XTokenCrypto ──► (XApiClient | TweetSyncModule | RadarModule consumers)

ObservationInputChecker (validator+dedup+budget+metrics)
TransactionalIngestWriter (5 SQL writers)             ─► ObservationIngestion
ObservationPublishDispatcher

LoginAttemptTracker ─┐
TokenPairIssuer     ─┼─► AuthService
AuthAccountRepo     ─┘

TweetSyncScheduler ─► UserTweetSyncer ─► (TweetFetcher | TweetFetchResultProcessor | XTokenRefresher)
InitialTweetSyncer ─► (same downstream)

GraphScanScheduler ─► UserGraphSyncer ─► (GraphFetcher | GraphFetchResultProcessor | GraphXTokenRefresher)
```

---

## 4. React split plans

Each component split follows the same shape: extract per-concern child components into a co-located folder, extract data + side-effects into a `use-<name>.hook.ts`, extract pure helpers into `<name>.util.ts`. The parent component becomes a ≤200-LOC composition root.

### 4.1 C1 — `app/settings/page.tsx` (778 → ≤200)

```
apps/dashboard/src/app/settings/
├── page.tsx                              # composition root, ≤80 LOC
└── _components/
    ├── profile-section.tsx
    ├── api-keys-section.tsx
    ├── notifications-section.tsx
    ├── extension-section.tsx
    ├── billing-section.tsx
    └── use-settings.hook.ts
```

### 4.2 C2 — `CampaignBubbleView.tsx` (596 → ≤200)

```
features/campaigns/bubble/
├── campaign-bubble-view.tsx              # ≤200
├── bubble-chart.tsx                      # d3/visx rendering
├── bubble-controls.tsx                   # zoom/filter UI
├── bubble-tooltip.tsx
├── use-bubble-data.hook.ts               # data + memoization
└── bubble.util.ts                        # scale + layout helpers
```

### 4.3 C3 — `CampaignCompareView.tsx` (572)

```
features/campaigns/compare/
├── campaign-compare-view.tsx
├── compare-header.tsx
├── compare-metric-row.tsx
├── compare-difference-bar.tsx
└── use-campaign-compare.hook.ts
```

### 4.4 C4 — `WorkspaceBrowser.tsx` (542)

```
features/workspace/browser/
├── workspace-browser.tsx
├── workspace-list.tsx
├── workspace-list-item.tsx
├── workspace-filters.tsx
└── use-workspace-browser.hook.ts
```

### 4.5 C5 — `shared/components/DockviewWorkspace.tsx` (515)

```
shared/components/dockview-workspace/
├── dockview-workspace.tsx
├── panel-registry.ts                     # component map
├── use-layout-persistence.hook.ts        # save/load/serialize
├── use-panel-events.hook.ts              # dockview event wiring
└── dockview.util.ts
```

### 4.6 C6 — `LayoutProfileSwitcher.tsx` (491)

```
shared/components/layout-profile-switcher/
├── layout-profile-switcher.tsx
├── profile-menu.tsx
├── save-profile-dialog.tsx
├── delete-confirm-dialog.tsx
└── use-profile-actions.hook.ts
```

### 4.7 C7 — `NeighborhoodPanel.tsx` (486)

```
features/network/neighborhood/
├── neighborhood-panel.tsx
├── neighborhood-list.tsx
├── neighborhood-controls.tsx
└── use-neighborhood.hook.ts
```

### 4.8 C8 — `NetworkContext.tsx` (478)

Standards (§State Management) explicitly require context, provider, and the consumer hook to be in **separate files**. Split:

```
features/network/context/
├── network.context.tsx                   # createContext + type
├── network.provider.tsx                  # provider + state
├── use-network.hook.ts                   # useContext wrapper
└── network.reducer.ts                    # if state is reducer-based
```

### 4.9 C9 — `CampaignListFilters.tsx` (468)

```
features/campaigns/list-filters/
├── campaign-list-filters.tsx
├── platform-filter.tsx
├── severity-filter.tsx
├── date-range-filter.tsx
├── status-filter.tsx
└── use-filter-state.hook.ts
```

### 4.10 C10 — `PathFinderPanel.tsx` (465)

```
features/network/path-finder/
├── path-finder-panel.tsx
├── endpoint-picker.tsx
├── path-results.tsx
├── path-hop.tsx
└── use-path-finder.hook.ts
```

### 4.11 C11 — `EvidenceBoardPanel.tsx` (459)

```
features/investigations/evidence-board/
├── evidence-board-panel.tsx
├── evidence-column.tsx
├── evidence-card.tsx
├── add-evidence-dialog.tsx
└── use-evidence-board.hook.ts
```

### 4.12 C12 — `app/radar/page.tsx` (445)

```
app/radar/
├── page.tsx                              # composition root, ≤80
└── _components/
    ├── radar-header.tsx
    ├── radar-watchlist-panel.tsx
    ├── radar-scan-status-panel.tsx       # already exists; just wire
    └── use-radar-page.hook.ts
```

### 4.13 C13 — `EntityGraph.tsx` (435)

```
features/entities/graph/
├── entity-graph.tsx
├── graph-canvas.tsx                      # rendering
├── graph-legend.tsx
├── graph-controls.tsx
└── use-entity-graph.hook.ts
```

### 4.14 C14 — `ActivityCharts.tsx` (432)

Split per chart type:

```
features/activity/charts/
├── activity-charts.tsx                   # composes the below
├── platform-distribution-chart.tsx
├── time-of-day-chart.tsx
├── volume-trend-chart.tsx
├── severity-mix-chart.tsx
└── use-activity-data.hook.ts
```

### 4.15 C15 — `IOCPanel.tsx` (431)

```
features/campaigns/ioc/
├── ioc-panel.tsx
├── ioc-list.tsx
├── ioc-row.tsx
├── ioc-detail.tsx
└── use-ioc.hook.ts
```

### 4.16 C16 — `ReportScheduleManager.tsx` (374)

```
features/reports/schedule/
├── report-schedule-manager.tsx
├── schedule-form.tsx
├── schedule-list.tsx
├── schedule-row.tsx
└── use-report-schedule.hook.ts
```

### 4.17 C17 — `PlatformFlowChart.tsx` (368)

```
features/campaigns/platform-flow/
├── platform-flow-chart.tsx
├── flow-diagram.tsx
├── flow-legend.tsx
└── use-platform-flow.hook.ts
```

### 4.18 C18 — `ExecutiveSummaryReport.tsx` (358) — typecheck error pre-existing (see §7)

```
features/reports/executive-summary/
├── executive-summary-report.tsx
├── summary-header.tsx
├── kpi-grid.tsx
├── trend-section.tsx
├── recommendation-list.tsx
└── use-executive-summary.hook.ts
```

### 4.19 C19 — `AlertFeed.tsx` (351)

```
features/alerts/feed/
├── alert-feed.tsx
├── alert-row.tsx
├── alert-filters.tsx
└── use-alert-feed.hook.ts
```

### 4.20 C20 — `CampaignOverlapChart.tsx` (348)

```
features/campaigns/overlap/
├── campaign-overlap-chart.tsx
├── overlap-matrix.tsx
├── overlap-tooltip.tsx
└── use-overlap-data.hook.ts
```

### 4.21 C21 — `TemporalCoordinationHeatmap.tsx` (347)

```
features/campaigns/temporal-coordination/
├── temporal-coordination-heatmap.tsx
├── heatmap-grid.tsx
├── heatmap-legend.tsx
└── use-temporal-coordination.hook.ts
```

### 4.22 C22 — `PanelCatalogDrawer.tsx` (344)

```
shared/components/panel-catalog-drawer/
├── panel-catalog-drawer.tsx
├── catalog-list.tsx
├── catalog-item.tsx
└── use-panel-search.hook.ts
```

### 4.23 C23 — `app/shield/page.tsx` (344)

```
app/shield/
├── page.tsx
└── _components/
    ├── shield-overview.tsx
    ├── shield-rule-list.tsx
    └── use-shield-page.hook.ts
```

### 4.24 C24 — `CampaignDetailView.tsx` (340)

```
features/campaigns/detail/
├── campaign-detail-view.tsx
├── detail-header.tsx
├── detail-metrics.tsx
├── detail-timeline.tsx
└── use-campaign-detail.hook.ts
```

### 4.25 C25 — `CampaignListView.tsx` (336)

```
features/campaigns/list/
├── campaign-list-view.tsx
├── campaign-row.tsx
├── list-toolbar.tsx
└── use-campaign-list.hook.ts
```

### 4.26 C26 — `ThreatMap.tsx` (333)

```
features/activity/threat-map/
├── threat-map.tsx
├── map-canvas.tsx
├── map-legend.tsx
└── use-threat-map.hook.ts
```

### 4.27 C27 — `CampaignEvidenceFeed.tsx` (327)

```
features/campaigns/evidence/
├── campaign-evidence-feed.tsx
├── evidence-row.tsx
└── use-evidence-feed.hook.ts
```

### 4.28 C28 — `CampaignReportExport.tsx` (315)

```
features/campaigns/report-export/
├── campaign-report-export.tsx
├── export-form.tsx
├── export-preview.tsx
└── use-report-export.hook.ts
```

### 4.29 C29 — `shared/components/Sidebar.tsx` (307)

```
shared/components/sidebar/
├── sidebar.tsx
├── sidebar-group.tsx
├── sidebar-nav-item.tsx
└── use-sidebar-state.hook.ts
```

### 4.30 C30 — `CampaignSummaryPanel.tsx` (305)

```
features/campaigns/summary/
├── campaign-summary-panel.tsx
├── summary-stat.tsx
├── summary-trend.tsx
└── use-campaign-summary.hook.ts
```

### 4.31 C31 — `EntitySentimentOverTime.tsx` (304)

```
features/entities/sentiment/
├── entity-sentiment-over-time.tsx
├── sentiment-chart.tsx
└── use-entity-sentiment.hook.ts
```

### 4.32 C32 — `AuditFilterContext.tsx` (304)

Same context/provider/hook split as C8:

```
features/audit/context/
├── audit-filter.context.tsx
├── audit-filter.provider.tsx
├── use-audit-filter.hook.ts
└── audit-filter.reducer.ts
```

### 4.33 C33 — `CollectorHealthSummary.tsx` (299)

```
features/home/collector-health/
├── collector-health-summary.tsx
├── health-stat.tsx
├── health-trend.tsx
└── use-collector-health.hook.ts
```

### 4.34 C34 — `CommandPalette.tsx` (293)

```
shared/components/command-palette/
├── command-palette.tsx
├── palette-list.tsx
├── palette-input.tsx
├── use-command-search.hook.ts
└── use-command-shortcuts.hook.ts
```

### 4.35 C35 — `AccountRiskTimeline.tsx` (291)

```
features/accounts/risk-timeline/
├── account-risk-timeline.tsx
├── risk-chart.tsx
├── risk-event-row.tsx
└── use-risk-timeline.hook.ts
```

### 4.36 C36 — `AccountFilters.tsx` (285)

```
features/accounts/filters/
├── account-filters.tsx
├── tier-filter.tsx
├── language-filter.tsx
├── activity-filter.tsx
└── use-account-filters.hook.ts
```

### 4.37 C37 — `RadarScanStatusPanel.tsx` (273)

```
features/radar/panels/scan-status/
├── radar-scan-status-panel.tsx
├── scan-row.tsx
└── use-scan-status.hook.ts
```

### 4.38 C38 — `SelectionPanel.tsx` (269)

```
features/network/selection/
├── selection-panel.tsx
├── selection-summary.tsx
├── selection-actions.tsx
└── use-selection.hook.ts
```

### 4.39 C39 — `ConfidenceTrendChart.tsx` (268)

```
features/campaigns/confidence-trend/
├── confidence-trend-chart.tsx
├── confidence-chart.tsx
├── confidence-legend.tsx
└── use-confidence-trend.hook.ts
```

### 4.40 C40 — `AccountActivityCalendar.tsx` (268)

```
features/accounts/activity-calendar/
├── account-activity-calendar.tsx
├── calendar-grid.tsx
├── calendar-day-cell.tsx
└── use-activity-calendar.hook.ts
```

### 4.41 H1 — `useGraphSetup.ts` (570) → 4 hooks

```
features/network/graph/
├── use-graph-setup.hook.ts          # composition entry, ≤80 LOC
├── use-graph-instance.hook.ts       # create + dispose graph instance
├── use-graph-data.hook.ts           # fetch + memoize nodes/edges
├── use-graph-events.hook.ts         # bind/unbind interaction handlers
└── use-graph-style.hook.ts          # styles + theme reactions
```

### 4.42 H2/H3/H6–H10 — Workspace configs (>200 LOC)

Workspace config files declare panel registries for Dockview. Split into a parent `workspace.ts` (≤100 LOC, exports the assembled config) and a per-panel-group fragment under `_workspace/`:

```
features/accounts/account-detail/
├── account-detail.workspace.ts      # imports + assembles
└── _workspace/
    ├── identity-panels.ts
    ├── engagement-panels.ts
    ├── risk-panels.ts
    └── network-panels.ts
```

Apply identically to: `account-detail.workspace.ts`, `campaign-detail.workspace.ts`, `workspace.workspace.ts`, `shield.workspace.ts`, `activity.workspace.ts`, `home.workspace.ts`, `entity-detail.workspace.ts`.

### 4.43 H4 — `useRadarRpc.ts` (313)

Split per RPC endpoint:

```
features/radar/hooks/
├── use-radar-rpc.hook.ts            # facade — re-exports the per-endpoint hooks
├── use-radar-watchlist.hook.ts
├── use-radar-scan-status.hook.ts
├── use-radar-events.hook.ts
└── use-radar-trigger-scan.hook.ts
```

### 4.44 H5 — `useLayoutProfiles.hook.ts` (311)

```
shared/hooks/layout-profiles/
├── use-layout-profiles.hook.ts      # facade
├── use-layout-profile-list.hook.ts
├── use-layout-profile-mutations.hook.ts
└── use-layout-profile-sync.hook.ts
```

### 4.45 React-side test plan

For every new component file: `<name>.test.tsx` co-located. For every new hook: `<name>.hook.test.ts`. Tests use Vitest + Testing Library (unified version landed by A). Each split component gets at minimum: a render-without-error test and an interaction test per public callback prop.

---

## 5. Verification

Done definition for sub-project D:

- [ ] `pnpm lint` passes with NO `max-lines` overrides except the documented repository exemption (R3 + `campaign-graph.repository.ts` if same).
- [ ] `pnpm typecheck` passes across all workspaces (assumes pre-existing typecheck errors in §7 have been resolved — see open question).
- [ ] `pnpm test` runs all new `.spec.ts` and `.test.tsx` files; line coverage for new classes ≥ existing baseline.
- [ ] Behavior parity: characterization tests written **before** each split (capturing current observable behavior of `RabbitmqService.publish`, `XAuthService.handleCallback`, `ObservationIngestion.processItem`, `AuthService.login`, `TweetSyncService.cronSync`, `GraphScanner.cronScan`) pass after the split.
- [ ] No `@Injectable()` class has > 3 business deps (the 4 facade exemptions are explicit and documented inline).
- [ ] No `@Injectable()` class has any `private` async or business-logic method (`private readonly` fields and `private` getters for derived values OK).
- [ ] No `.tsx` component file exceeds 200 LOC.
- [ ] No `.hook.ts` file exceeds 200 LOC.
- [ ] No new file uses `*Service` suffix where a descriptive suffix from §Naming applies (`.publisher.ts`, `.scheduler.ts`, `.writer.ts`, `.processor.ts`, etc.).
- [ ] The `eslint-disable` ledger introduced by sub-project A's §5 fallback strategy has zero remaining entries that point to "sub-project D" (D's PR removes them).
- [ ] All 6 NestJS service tests, 5 writer tests, 4 repository tests, 4 graph-scanner tests, 5 tweet-sync tests, 4 auth tests, 5 x-auth tests, 6 rabbitmq tests = 39 new NestJS `.spec.ts` files all green.
- [ ] All 40 component punch-list entries (C1–C40) produce composition-root + ≥ 3 child components + ≥ 1 hook each = ~200 new dashboard files all green.

---

## 6. Open questions inside D (user input needed before implementation)

1. **TweetSyncModule public symbol breakage:** Deleting `TweetSyncService` breaks the public symbol that the existing `initialSync` controller call site uses. Acceptable to update the controller in the same PR (yes, recommended) or do we need a back-compat re-export shim for one release? Recommendation: update inline, no shim.
2. **`XTokenRefresher` vs `GraphXTokenRefresher`:** Both N5 and R4 introduce a class that refreshes X tokens for a `CommunityUser`. They share identical logic. Lift to `apps/api/src/app/modules/x-auth/x-community-token.refresher.ts` and share, OR keep duplicated for module-locality? Recommendation: lift to a shared class — single source of truth wins.
3. **`TokenPairIssuer` location:** Lives in `apps/api/src/app/modules/auth/` per N4, but `TokenService` (`libs/common/src/services/token.service.ts`) is the natural owner. Decision: extend `TokenService` (in libs/common) to expose the TTL-annotated pair, or keep `TokenPairIssuer` as an app-module-level wrapper? Recommendation: extend `TokenService` to keep all token construction in one place — but this enlarges the libs/common scope of D. User decision required.
4. **Repository exemptions:** R3 is exempt per §1.2. Are there other repositories in the existing codebase (under 200 LOC today but borderline, e.g. `campaign-analysis.repository.ts`, `campaign-timeline.repository.ts`) that should be explicitly tagged exempt to prevent future false positives? Recommendation: scan all `.repository.ts` files during implementation; tag any pure-data-access file with ≥ 5 SQL methods.
5. **Dashboard page composition vs RSC migration:** The dashboard is currently a Next.js App-Router project. The standards §Component Patterns prefer Server Components by default. The split plans in §4 do NOT convert any client component to a server component — they preserve the existing `'use client'` directive on each composition root. Acceptable, or should D include an RSC audit and migration as well? Recommendation: defer RSC migration to a separate sub-project (call it F) — it is a behavior-change, not refactor-only.
6. **Workspace-config splits (H2/H3/H6–H10):** These are data files, not logic. The 200-LOC rule arguably should not apply to declarative configuration arrays. Standards §Architecture says "no component should exceed 200 lines or handle multiple concerns" — a config file does not handle concerns. Recommendation: tag workspace configs as `data-config` and exempt from `max-lines`, keep their existing files unchanged. Removes ~7 entries from the punch-list. User decision required.
7. **Facade exemption acceptability:** Several splits in §3 land on "3 deps + 1 facade that holds the rest". The standard permits "create facade" but does not define how many facades are too many. Recommendation: explicitly limit to 1 facade per orchestrator class. Flag any class with > 1 injected facade for re-review.

---

## 7. Risks & rollback

| Risk                                                                                                                                                                                                | Likelihood | Mitigation                                                                                                                                              |
| --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Behavior drift during split (esp. `processItem` transactional ordering)                                                                                                                             | High       | Characterization test written first — must pass byte-identical SQL log against fixture inputs before and after split.                                   |
| Module rebuild cycles in NestJS DI (esp. across X-auth ↔ tweet-sync ↔ radar via shared `XTokenCrypto`)                                                                                              | Medium     | DI graph documented in §3.7. Use NestJS DI compiler diagnostics on every commit (lint config from A includes `@nestjs/cli` build check).                |
| Dashboard route flicker from prop-drilling change in C8 / C32 context splits                                                                                                                        | Low        | Provider state shape unchanged; only file structure. Add render-stability test in the component test for each context.                                  |
| ~200 new dashboard files balloon review time                                                                                                                                                        | High       | PRs split by feature folder; each component punch-list entry is one self-contained PR. Use feature-flag merge order if needed.                          |
| Pre-existing typecheck errors in dirty-tree (per audit Section 6, including `ExecutiveSummaryReport.tsx`) re-surface in D's PRs                                                                     | High       | Per audit Section 6 final note, these errors are NOT scoped into A–E. D's PRs cannot land until those errors are resolved out-of-band. Hard dependency. |
| `XAuthService.encryptTokens`/`decryptTokens` is called from `TweetSyncService` and possibly `GraphScanner` after split — `XTokenCrypto` extraction must be in scope before either caller is touched | Medium     | Order N2 → N5 → R4 inside D. PRs strictly sequenced.                                                                                                    |

Rollback: per-PR. Since D merges last, any single PR can be reverted without re-touching A/E/B/C output.

---

## 8. Pre-existing typecheck errors

Per audit Section 6 final note, these block CI on every refactor PR and are NOT scoped into A–E:

- `apps/api/src/app/modules/stats/stats.controller.ts`
- `apps/api/src/app/modules/config/config-store.controller.ts`
- `apps/dashboard/src/features/reports/ExecutiveSummaryReport.tsx`
- (others — full inventory needed)

D's implementation depends on these being resolved before D starts. Listed here as an external dependency, NOT as part of D's punch-list. The user must make the separate decision on how to handle them (own sub-project, fix in-place per file, or `@ts-expect-error` with TODO ref).

---

## 9. Out-of-scope confirmations

For clarity on what D does **not** do:

- D does not add lint/format/pre-commit — sub-project A.
- D does not upgrade NestJS — sub-project E.
- D does not remove Drizzle — sub-project B.
- D does not rename `infrastructure/` or move legacy directories — sub-project C.
- D does not migrate dashboard client components to React Server Components — see §6 Q5.
- D does not introduce new features, new endpoints, new RPC methods, or new workspace layouts.
- D does not modify SQL schema or migrations.
- D does not modify Python `services/*`.

---

## 10. Approval gate

Per brainstorming skill, this draft is presented for user review. The user must:

1. Confirm the punch-list in §1 is exhaustive (any flagged file we missed?).
2. Resolve the 7 open questions in §6.
3. Confirm dependency on §8 (pre-existing typecheck errors) is acknowledged and assigned its own workstream.
4. Approve the integration order (D merges LAST: A → E → B → C → D).
5. Confirm test-file plan (~39 NestJS specs + ~200 React tests) is acceptable scope.

On approval, this draft is renamed to remove the "(DRAFT)" suffix, committed, and the workflow proceeds to `superpowers:writing-plans` per the brainstorming skill terminal state.

---

## 11. Self-Review Patches (2026-06-04)

Cross-spec self-review surfaced consistency gaps. The items below take precedence where they conflict with §3 or §4.

### 11.1 Import alias is post-C (`@dissipate/persistence/...`)

Every D refactor plan that imports entities, repositories, or data-source utilities MUST use `@dissipate/persistence/...`, not `@dissipate/infrastructure/...`. Reason: C renames the workspace package. D branches off post-C `main`, so D's diff already operates on the new alias.

Affected rows in §3 (NestJS) and §4 (React, if any): mentally substitute `@dissipate/persistence` for every `@dissipate/infrastructure` import in the new file plans.

### 11.2 Preserve E's `auth.service.ts` null-handling during the split (BLOCKER coordination)

E's spec §6.5/§6.8 adds `?? defaultValue` null-handling at `auth.service.ts` and the four guards. D §3.4 splits `auth.service.ts` into multiple classes. The null-handling MUST be carried forward into whichever extracted class assumes the original responsibility.

D's implementation PR MUST:

1. Diff against the post-E `auth.service.ts` (NOT the pre-E original).
2. Catalogue each `?? defaultValue` site that E added.
3. Place each site in the new class that owns the original call path.
4. Re-run E's guard-narrowing tests after the split to confirm behavior is preserved.

The same coordination applies to any other file E touches that D later splits — currently `auth.service.ts` is the only known overlap.

### 11.3 Proposed D1 / D2 decomposition (SHOULD-FIX — user decision required)

Self-review flagged that D at 950 lines bundles two disjoint workstreams:

- **D1** — NestJS service & repository splits (N1–N5, R1/R2/R4) — ~39 new specs, ~1–2 sessions.
- **D2** — React component & hook splits (C1–C40, H1–H10) — ~200 new files, ~3–5 sessions, can be further phased per dashboard feature folder.

D1 and D2 share no DI, no migration, no lockfile state. They are independently mergeable post-C.

**Recommendation:** Split D into D1 + D2 before implementation. Surface to user in the batch-approval message.

### 11.4 `private` keyword for synchronous pure helpers (resolves §6 Q8)

Default interpretation: `private` for pure synchronous helpers is **permitted** as long as the class still passes the LOC + dep-count limits AND the helper has no async/IO behavior. Rationale: the standards rule targets hidden business logic (which is testable via separate classes). A pure formatter like `private buildKey(s: string): string` is not business logic.

If A's ESLint rule is set strict, those helpers must be moved to standalone utility modules under the same folder.

### 11.5 Hard dependency on pre-existing typecheck fix (BLOCKER 4 acknowledgement)

D's verification gates (`pnpm typecheck` across all workspaces) cannot pass while the pre-existing decorator-signature errors remain. D explicitly defers ownership to either user pre-A cleanup OR a new sub-project 0. D's implementation PR cannot land until that decision is made and acted upon.

### 11.6 D1 punch-list addition — re-author `x-auth.repository.spec.ts`

Per audit Section 6 entry "A Phase 0 revised" (2026-06-04): A deleted `apps/api/test/unit/x-auth/x-auth.repository.spec.ts` because the spec was architecturally stale (mocked the pre-B Drizzle chainable API; B's TypeORM rewrite of `x-auth.repository.ts` rendered the spec un-fixable with mechanical edits). D1 (which splits `x-auth.service.ts` into focused classes per spec §3.4) MUST re-author the repository spec using TypeORM mocks (`findOne`, `findOneBy`, `createQueryBuilder`, etc.) when it touches the x-auth module. The new spec(s) should cover at minimum the test cases the deleted file covered — read its git history (`git log --all -- apps/api/test/unit/x-auth/x-auth.repository.spec.ts`) at the parent commit to recover the original intent.
