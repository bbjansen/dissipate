# Contributing to Dissipate

This guide documents the development workflow for the Dissipate monorepo. The
tooling described here is mechanically enforced: most violations are caught at
`pnpm install`, on save (lint-staged), or in the husky pre-commit hook. Read
this once before opening your first pull request.

For the product overview and architecture, see [`README.md`](./README.md). For
ADRs, specs, and research, see [`docs/`](./docs/).

---

## 1. Prerequisites

| Tool    | Minimum version | Pin location                       |
| ------- | --------------- | ---------------------------------- |
| Node.js | `22.0.0`        | `package.json` → `engines.node`    |
| pnpm    | `10.0.0`        | `package.json` → `engines.pnpm`    |
| Docker  | recent          | required for the dev compose stack |
| Git     | recent          | required for husky hooks           |

pnpm itself is pinned via `packageManager` (`pnpm@10.28.1`); use `corepack
enable` to let Node resolve it automatically.

Python services (`services/*`) are managed independently and excluded from the
pnpm workspace. See each service's own `README` for its Python toolchain.

---

## 2. Setup

```bash
# 1. Clone and enter the repo
git clone <repo-url> dissipate
cd dissipate

# 2. Install dependencies (also installs the husky pre-commit hook
#    via the `prepare` script in the root package.json)
pnpm install

# 3. Copy the environment template and fill in real values
cp .env.example .env
# .env is gitignored. Read .env.example header for the secret rotation policy.

# 4. (Optional) Bring up the dev infrastructure stack
docker compose -f docker-compose.dev.yml up -d
```

`pnpm install` is the only setup command you need; do not run
`npm install` or `yarn install`. The repo uses pnpm's hoisted node-linker (see
[`.npmrc`](./.npmrc)) because NestJS DI requires single-instance framework
packages across workspace boundaries.

---

## 3. Workspace layout

The pnpm workspace globs are defined in
[`pnpm-workspace.yaml`](./pnpm-workspace.yaml).

| Path                      | Purpose                                                                  |
| ------------------------- | ------------------------------------------------------------------------ |
| `apps/api/`               | NestJS public + analyst API (Fastify)                                    |
| `apps/analysis-pipeline/` | NestJS worker host that drives the analysis topology                     |
| `apps/websocket-gateway/` | NestJS Socket.IO gateway for real-time analyst feeds                     |
| `apps/dashboard/`         | Next.js 14 analyst dashboard (React 18, Dockview, TanStack Query)        |
| `libs/common/`            | Cross-cutting TypeScript utilities (config, logging, errors)             |
| `libs/crypto/`            | HMAC, AES-256-GCM, DP noise primitives                                   |
| `libs/domain/`            | Pure domain types and value objects (no framework deps)                  |
| `libs/persistence/`       | TypeORM data source, entities, migrations (formerly `infrastructure/`)   |
| `libs/queues/`            | RabbitMQ queue definitions and typed publishers/consumers                |
| `extension/`              | Browser extension (TypeScript, Vite, WebExtensions)                      |
| `services/*` (Python)     | Analysis workers — NOT in the pnpm workspace; managed independently      |
| `infra/`                  | Compose helpers, k8s manifests, Grafana/Prometheus configs, db tooling   |
| `scripts/`                | Repo tooling (privacy invariants, exact-version checker, codemods, etc.) |
| `tests/e2e/`              | End-to-end test runner and docker-compose stack                          |

The Python services `services/llm-router` and `services/data-collector` are
intentionally excluded from the pnpm workspace (see
[`pnpm-workspace.yaml`](./pnpm-workspace.yaml)).

---

## 4. Daily workflow scripts

All commands run from the repo root unless noted otherwise.

### Root scripts (run across all workspaces)

| Command                   | What it does                                                           |
| ------------------------- | ---------------------------------------------------------------------- |
| `pnpm build`              | `pnpm -r build` — build every workspace that defines a `build` script. |
| `pnpm typecheck`          | `pnpm -r typecheck` — `tsc --noEmit` across every workspace.           |
| `pnpm lint`               | `eslint .` — flat-config lint over the whole tree.                     |
| `pnpm lint:fix`           | `eslint . --fix` — autofix lint violations where possible.             |
| `pnpm format`             | `prettier --write .` — format the entire repo.                         |
| `pnpm format:check`       | `prettier --check .` — verify formatting without writing.              |
| `pnpm test`               | `pnpm -r test` — run every workspace's `test` script (Vitest).         |
| `pnpm test:int`           | Spins up the integration docker-compose stack and runs the e2e suite.  |
| `pnpm migration:run`      | Apply pending TypeORM migrations against the configured data source.   |
| `pnpm migration:revert`   | Revert the most recent TypeORM migration.                              |
| `pnpm migration:show`     | List applied / pending migrations.                                     |
| `pnpm migration:generate` | Generate a new migration from current entity diff.                     |
| `pnpm migration:create`   | Create an empty migration scaffold.                                    |
| `pnpm test:privacy:*`     | Five privacy-invariant scripts (see Section 5).                        |

### Per-workspace scripts

The NestJS apps share a consistent surface. Run them from the workspace root or
via `pnpm --filter`.

| Workspace                | Notable scripts                                                                              |
| ------------------------ | -------------------------------------------------------------------------------------------- |
| `apps/api`               | `start`, `start:dev`, `test`, `test:e2e`, `typecheck`                                        |
| `apps/analysis-pipeline` | `build`, `start`, `start:dev`, `test`, `test:watch`, `test:integration`, `typecheck`         |
| `apps/websocket-gateway` | `build`, `start`, `start:dev`, `test`, `test:watch`, `test:integration`, `lint`, `typecheck` |
| `apps/dashboard`         | `dev` (Next.js on port 3001), `build`, `start`, `test`, `test:watch`, `typecheck`            |
| `libs/persistence`       | `typecheck` (other libs follow the same pattern)                                             |

Example:

```bash
pnpm --filter @dissipate/api start:dev
pnpm --filter @dissipate/dashboard dev
pnpm --filter @dissipate/api test
```

---

## 5. Code standards (mechanically enforced)

The following tooling runs automatically. None of it is optional.

### 5.1 What runs where

| Layer              | Tool                                                           | Trigger                                |
| ------------------ | -------------------------------------------------------------- | -------------------------------------- |
| Format             | Prettier `3.8.3`                                               | `pnpm format`, lint-staged             |
| Lint (JS/TS)       | ESLint `9.39.4` (flat config)                                  | `pnpm lint`, lint-staged               |
| Lint (React)       | `eslint-plugin-react` + `react-hooks` + `jsx-a11y` + `unicorn` | `apps/dashboard/**` override           |
| Types              | TypeScript `5.8.3`                                             | `pnpm typecheck`, IDE                  |
| Tests              | Vitest `3.2.2` (root-pinned via `pnpm.overrides`)              | `pnpm test`, `pnpm -r test`            |
| Pre-commit         | husky `9.1.7` + lint-staged `17.0.7`                           | `git commit` (see `.husky/pre-commit`) |
| Exact versions     | `scripts/check-exact-versions.js`                              | lint-staged on `package.json`          |
| Privacy invariants | `scripts/privacy-checks/*.js` (×5)                             | husky pre-commit                       |

The pre-commit hook is the gate: it runs `pnpm exec lint-staged` followed by
all five privacy checks. See [`.husky/pre-commit`](./.husky/pre-commit).

### 5.2 lint-staged matrix

Defined in the root [`package.json`](./package.json).

```
*.{ts,tsx}            → eslint --fix --max-warnings=0  →  prettier --write
*.{js,mjs,json,md,yml,yaml} → prettier --write
package.json          → node scripts/check-exact-versions.js
```

`--max-warnings=0` means a new lint warning on a touched file blocks the
commit.

### 5.3 NestJS standards (apps + libs)

Reference: `~/.claude/coding-standards/NESTJS-STANDARDS-FULL.md` (external —
not mirrored into this repo; an extract of the rules that the linter enforces
follows).

| Rule                                                                                                                                                                                                                                                                                                                                                 | Enforcement                                                          |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------- |
| ≤ 200 LOC per service (excluding blank lines and comments)                                                                                                                                                                                                                                                                                           | `max-lines` error in `eslint.config.mjs` (500 for `*.repository.ts`) |
| ≤ 3 business-logic constructor deps (excluding framework singletons)                                                                                                                                                                                                                                                                                 | `max-params` warn in `eslint.config.mjs`                             |
| No private methods on services — extract to a helper class                                                                                                                                                                                                                                                                                           | Reviewed; standards doc §Services                                    |
| Descriptive file suffixes (`.importer.ts`, `.scheduler.ts`, `.processor.ts`, `.publisher.ts`, `.listener.ts`, `.handler.ts`, `.builder.ts`, `.factory.ts`, `.validator.ts`, `.transformer.ts`, `.adapter.ts`, `.provider.ts`, `.mapper.ts`, `.guard.ts`, `.interceptor.ts`, `.filter.ts`, `.pipe.ts`, `.module.ts`, `.controller.ts`, `.service.ts`) | Reviewed; standards doc §Naming                                      |
| Class names match file purpose (`FileImporter`, NOT `FileImporterService`)                                                                                                                                                                                                                                                                           | Reviewed                                                             |

Framework singletons exempt from `max-params` counting: `Logger`,
`ConfigService`, `DataSource`, `Reflector`, `EventEmitter2`, `ModuleRef`. See
the header comment in [`eslint.config.mjs`](./eslint.config.mjs).

Test files (`*.spec.ts`, `*.test.ts`, `*.e2e-spec.ts`) and repositories
(`*.repository.ts`) get a relaxed `max-lines` budget of 500.

### 5.4 React / Next.js standards (`apps/dashboard/**`)

Reference: `~/.claude/coding-standards/REACT-NEXTJS-STANDARDS.md` (external).

| Rule                                                    | Enforcement                                               |
| ------------------------------------------------------- | --------------------------------------------------------- |
| ≤ 200 LOC per component                                 | `max-lines` error (shared root rule)                      |
| kebab-case filenames                                    | `unicorn/filename-case: ['error', { case: 'kebabCase' }]` |
| Context / Provider / Hook triple (one concern per file) | Reviewed; standards doc §State                            |
| Extract logic from components into hooks under `hooks/` | Reviewed                                                  |
| Compose UIs from small, focused components              | Reviewed                                                  |
| React hooks rules + JSX a11y baseline                   | `react-hooks` + `jsx-a11y` recommended configs            |

### 5.5 Privacy invariants (pre-commit)

Five scripts in [`scripts/privacy-checks/`](./scripts/privacy-checks/) run on
every commit. Each is a heuristic grep over `src/` and exits non-zero if it
finds a violation:

| Script                    | Fails the commit if                                                     |
| ------------------------- | ----------------------------------------------------------------------- |
| `no-raw-text.js`          | A `raw_text = ...` assignment appears in any tracked TypeScript source. |
| `no-raw-embeddings.js`    | `dpEpsilon` is set to `null` / `undefined` in non-test production code. |
| `no-hmac-keys.js`         | A hex literal ≥ 32 chars appears in non-test source (likely HMAC key).  |
| `no-plaintext-cookies.js` | Any tracked file matches a cookie-jar shape outside `*/fixtures/`.      |
| `pseudonymized-ids.js`    | `platform_author_id` is assigned a raw username or email.               |

These cover privacy CRITICALs from the 2026-05-21 security audit (see
[`docs/audits/`](./docs/audits/)).

### 5.6 Exact-version enforcement

Reference: `~/.claude/coding-standards/PACKAGE-JSON-STANDARDS.md` (external).

Range specifiers (`^`, `~`, `>=`, `<=`, `>`, `<`, hyphen ranges, `||`,
wildcards) are forbidden in any `dependencies`, `devDependencies`,
`peerDependencies`, or `optionalDependencies` entry.
[`scripts/check-exact-versions.js`](./scripts/check-exact-versions.js) enforces
this on every staged `package.json`. Allowed protocols: `workspace:`, `file:`,
`link:`, `git+`, `git://`, `http://`, `https://`, `npm:`.

[`.npmrc`](./.npmrc) sets `save-exact=true` so `pnpm add` produces exact
versions by default.

---

## 6. Branching and commits

### Branch naming

All work happens on feature branches off `main`. Direct commits to `main` are
not accepted.

| Prefix      | Use for                                         |
| ----------- | ----------------------------------------------- |
| `feature/`  | New features or enhancements                    |
| `fix/`      | Bug fixes (also `bugfix/`)                      |
| `refactor/` | Internal restructuring with no behaviour change |
| `chore/`    | Maintenance, dependency bumps, tooling          |
| `docs/`     | Documentation only                              |
| `test/`     | Test additions or fixes                         |
| `patch/`    | Small isolated patches                          |

Examples:

```
feature/x-auth-token-rotation
fix/dashboard-graph-resize
refactor/drizzle-removal
chore/bump-typeorm-0.3.30
docs/contributing-guide
```

### Commit messages

Use [Conventional Commits](https://www.conventionalcommits.org/):

```
<type>(<scope>): <subject>

<optional body>
```

Examples:

```
fix(api): restore public access to data-browse endpoints
refactor(dashboard): split CampaignCompareView into widgets
chore(deps): bump @nestjs/core to 11.1.24
docs: add CONTRIBUTING.md with post-refactor workflow
```

Subject line ≤ 72 chars, imperative mood, no trailing period.

### No direct merges to `main`

Every change ships through a pull request. Even single-commit fixes from
maintainers go through PR review.

---

## 7. PR checklist

Before requesting review, confirm:

- [ ] `pnpm typecheck` is green.
- [ ] `pnpm lint` is green (0 errors; new warnings on touched files are blocked
      by lint-staged anyway).
- [ ] `pnpm format:check` is green.
- [ ] `pnpm test` is green for affected workspaces.
- [ ] The pre-commit hook fired on every commit (no `--no-verify`).
- [ ] All new / modified `package.json` entries use exact versions.
- [ ] Branch is rebased on (or merged up to) the current `main`.
- [ ] No new `TODO` / `FIXME` comments without an `eslint-disable -- TODO: sub-project <X>, ref docs/audits/...` rationale (see Section 7.1).
- [ ] Migrations: any new TypeORM migration is reversible and committed
      alongside the entity diff.
- [ ] Security: no secrets, cookies, or hex keys in tracked files.

### 7.1 The `eslint-disable -- TODO: sub-project <X>` pattern

When a refactor is in progress and a touched file legitimately can't satisfy
all rules in this PR, leave an inline directive that names the owning
sub-project:

```ts
/* eslint-disable @typescript-eslint/no-require-imports -- TODO: sub-project D, ref docs/audits/2026-06-04-monorepo-refactor-gap-audit.md */
```

This is the only sanctioned way to land a temporary rule exemption. Bare
`eslint-disable` directives without a `-- TODO:` rationale are rejected.

---

## 8. Testing posture

| Layer              | Where it lives                                                                       | How to run                                                  |
| ------------------ | ------------------------------------------------------------------------------------ | ----------------------------------------------------------- |
| Unit               | `<workspace>/src/**/*.spec.ts`                                                       | `pnpm --filter <workspace> test`                            |
| Integration        | `apps/analysis-pipeline/test/integration`, `apps/websocket-gateway/test/integration` | `pnpm --filter <workspace> test:integration`                |
| API e2e            | `apps/api/tests/e2e`                                                                 | `pnpm --filter @dissipate/api test:e2e`                     |
| Repo e2e           | `tests/e2e/`                                                                         | `pnpm test:int` (boots `tests/e2e/docker-compose.test.yml`) |
| Privacy invariants | `scripts/privacy-checks/`                                                            | `pnpm test:privacy:<name>` (also runs in pre-commit)        |
| Dashboard          | `apps/dashboard/**/*.test.{ts,tsx}`                                                  | `pnpm --filter @dissipate/dashboard test`                   |

Vitest is unified at `3.2.2` via `pnpm.overrides` in the root
[`package.json`](./package.json) so test runs are reproducible regardless of
which workspace owns the spec.

---

## 9. Adding a new dependency

```bash
# Production dependency (exact version, in a specific workspace)
pnpm --filter @dissipate/api add -E <pkg>@<version>

# Dev dependency at the repo root
pnpm add -DE <pkg>@<version>

# Workspace-internal dependency (no version, use the workspace protocol)
pnpm --filter @dissipate/api add @dissipate/common@workspace:*
```

The `-E` / `--save-exact` flag is mandatory. `.npmrc` enforces it by default,
and `scripts/check-exact-versions.js` blocks the commit if any range slips in.

### Repo-wide pins (`pnpm.overrides`)

Some packages — TypeScript, Vitest, the NestJS framework family, TypeORM,
class-validator, RxJS — are pinned for the entire workspace via
`pnpm.overrides` in the root [`package.json`](./package.json). To change one of
those versions, update the override (not the individual workspace) and run
`pnpm install`.

If you need to update a pinned override:

```bash
# Edit the version in pnpm.overrides → reinstall → typecheck → test
pnpm install
pnpm typecheck
pnpm test
```

### Security updates

```bash
pnpm audit
pnpm --filter <workspace> add -E <pkg>@<patched-version>
pnpm audit  # verify
git commit -m "fix(security): bump <pkg> to <version>"
```

---

## 10. Running the dev stack

The full local infrastructure (PostgreSQL + TimescaleDB, RabbitMQ, Redis,
analysis workers, etc.) lives in
[`docker-compose.dev.yml`](./docker-compose.dev.yml).

```bash
# Bring everything up
docker compose -f docker-compose.dev.yml up -d

# Bring everything down (keep volumes)
docker compose -f docker-compose.dev.yml down

# Reset state (drop volumes)
docker compose -f docker-compose.dev.yml down -v
```

Then start the apps you need against the running stack:

```bash
pnpm --filter @dissipate/api start:dev
pnpm --filter @dissipate/analysis-pipeline start:dev
pnpm --filter @dissipate/websocket-gateway start:dev
pnpm --filter @dissipate/dashboard dev
```

Test-only compose stacks live separately at
[`docker-compose.test.yml`](./docker-compose.test.yml) and
[`tests/e2e/docker-compose.test.yml`](./tests/e2e/docker-compose.test.yml).
