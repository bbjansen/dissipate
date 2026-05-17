# ADR-001: Drizzle ORM over TypeORM

**Date**: 2026-05-17
**Status**: Accepted
**Deciders**: Dissipate Core Team
**Category**: Technical

## Context

The NestJS boilerplate that Dissipate derives from ships with TypeORM as its default ORM. For a conventional CRUD application, TypeORM is a reasonable choice: it integrates cleanly with NestJS dependency injection, supports entity decorators, and provides repository abstractions that most TypeScript developers already know.

Dissipate is not a conventional CRUD application. Its primary write path ingests millions of pseudonymized social media observations per day into a PostgreSQL database that runs three non-standard extensions simultaneously: TimescaleDB for time-series hypertables and continuous aggregates, pgvector for 1536-dimension HNSW vector indexes, and pg_trgm for trigram full-text search. Each of these extensions requires column types, DDL syntax, or query constructs that have no first-class representation in TypeORM.

The specific friction points with TypeORM are:

**pgvector**: TypeORM has no built-in `vector` column type. The community package `typeorm-pgvector` adds this, but it is a thin, less-maintained shim. Index creation for HNSW (`USING hnsw (embedding vector_cosine_ops)`) must be written as raw SQL regardless.

**TimescaleDB hypertables and continuous aggregates**: `SELECT create_hypertable(...)` and `CREATE MATERIALIZED VIEW ... WITH (timescaledb.continuous)` are TimescaleDB-specific DDL. TypeORM migrations cannot express these natively; they must be wrapped in `queryRunner.query(...)` raw SQL calls. Compression policies (`add_compression_policy`) and retention policies follow the same pattern.

**Write throughput**: TypeORM wraps every insert in a `QueryBuilder` chain that re-parses column metadata, hydrates entity instances, and serialises results through the entity class on the way out. Benchmarks consistently show TypeORM at ~40–50K inserts/sec on a warm connection pool, whereas raw `pg` with batched `COPY FROM` reaches 200K+ rows/sec. Drizzle compiles its query builders to raw SQL at startup and pays no per-query hydration cost; it benchmarks at approximately 2x TypeORM write throughput without `COPY`, and it exposes `sql` tagged templates for bulk ingestion paths.

**Repository pattern compatibility**: Dissipate's service layer is designed around the repository pattern (consistent with the boilerplate conventions). Drizzle does not provide built-in repository classes, but repository classes can be implemented manually over Drizzle's query builder — a thin wrapper that keeps service code agnostic to the underlying query layer. All other boilerplate conventions (error hierarchy, module structure, guard/interceptor patterns, naming, testing) are retained unchanged.

The decision to adopt Drizzle is a deliberate, targeted divergence from the boilerplate on the ORM layer only, made because the boilerplate's ORM choice is incompatible with the project's primary technical requirements.

## Decision

Use **drizzle-orm** for all database query construction and **drizzle-kit** for schema migrations, in place of TypeORM. The Drizzle schema is the single source of truth for all table definitions, including TimescaleDB hypertables and pgvector columns. TimescaleDB-specific DDL (hypertable creation, compression policies, continuous aggregates, retention policies) is expressed as raw SQL within Drizzle migrations using the `sql` tagged template literal. Repository classes wrap Drizzle's query builder and implement the same interface expected by the service layer.

## Consequences

### Positive

- Write throughput on the hot observation ingestion path is approximately 2x TypeORM, reducing insert latency under peak load and providing headroom before the TimescaleDB `COPY`-based ingestion path becomes necessary.
- pgvector's `vector(1536)` column type is natively supported in Drizzle's schema definition DSL; no community shim is required. HNSW index creation is expressed directly in migrations via `sql` tagged templates.
- TimescaleDB DDL — hypertable creation, chunk intervals, compression policies, continuous aggregates — must be written in raw SQL regardless of ORM choice. Drizzle's `sql` tagged template literal handles this consistently without awkward `queryRunner.query()` escape hatches.
- Drizzle's schema-as-TypeScript produces strong type inference across the query layer, catching column mismatches and missing fields at compile time.
- drizzle-kit generates deterministic, reviewable SQL migrations from schema diffs, making it straightforward to audit what changes are applied to production.

### Negative

- The project diverges from the boilerplate's ORM conventions. Team members familiar with TypeORM patterns in NestJS boilerplate projects must learn Drizzle's query builder DSL and schema definition syntax.
- TypeORM's built-in repository and entity lifecycle hooks (before-insert, after-load, etc.) are not available. Any equivalent behaviour must be implemented explicitly in the service or repository layer.
- Drizzle's ecosystem of third-party plugins, seeding libraries, and NestJS integration packages is smaller than TypeORM's. Some boilerplate utilities that depend on TypeORM entities will need adaptation or replacement.

### Neutral

- TimescaleDB DDL (hypertables, continuous aggregates, compression, retention) always required raw SQL regardless of ORM. This consequence is identical whether TypeORM or Drizzle is used; it is not a cost introduced by this decision.
- The repository pattern itself is unchanged. The interface boundary between the service layer and the persistence layer is the same; only the implementation of the repository changes from TypeORM repository classes to Drizzle query builder calls.
