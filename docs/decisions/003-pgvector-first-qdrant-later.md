# ADR-003: pgvector as vector store, migrate to Qdrant at 10M vectors

**Date**: 2026-05-17
**Status**: Accepted
**Deciders**: Dissipate Core Team
**Category**: Technical

## Context

Dissipate stores three categories of embeddings per observation:

1. **Text embeddings** (1536 dimensions): DP-noised sentence embeddings generated locally by Transformers.js and used server-side for narrative clustering, semantic similarity, and content fingerprinting. These map to the `cc_what` lane of the cognitive tuple retrieval model.
2. **Visual embeddings** (CLIP, variable dimension): perceptual embeddings of media thumbnails, used for cross-platform image coordination detection and steganalysis triage.
3. **Profile embeddings** (variable dimension): aggregated behavioral feature vectors per pseudonymized author, used for cross-platform identity resolution.

All three embedding types require approximate nearest-neighbor (ANN) search: finding the K most similar vectors to a query vector without scanning the full table. ANN search is the inner loop of narrative clustering, coordination detection, and cross-platform correlation — the core analytical capabilities of the Global View product.

The options evaluated were:

**pgvector** (PostgreSQL extension): Adds `vector` column type and HNSW/IVFFlat indexes to PostgreSQL. Storage, transactions, access control, and backups are unified with the relational data. HNSW index (`ivfflat` or `hnsw` index method) supports cosine, L2, and inner product distance metrics. The HNSW implementation in pgvector is production-ready and has been in active use since 2023. The principal limitation is that HNSW index builds are single-threaded and become expensive as the index approaches tens of millions of vectors. Distributed vector search is not natively supported.

**Qdrant** (dedicated vector database service): A purpose-built vector search engine written in Rust, exposing a gRPC/HTTP API. Qdrant supports distributed deployments with replication, payload filtering during ANN search, and on-disk HNSW indexes that can handle hundreds of millions of vectors. It is well-maintained and has strong production adoption as of 2025–2026. The tradeoff is operational complexity: Qdrant is a separate service with its own deployment, backup, monitoring, and access control surface. Backup coordination must be synchronised with the PostgreSQL backup schedule to avoid a split-brain state between relational data and vector data.

**Weaviate / Pinecone**: Weaviate is a full vector database with a schema system and module ecosystem; it is heavier than Qdrant for a targeted embedding store use case. Pinecone is a managed cloud service with a per-vector pricing model that becomes expensive at scale and introduces a vendor lock-in dependency.

At MVP scale, Dissipate will store well under 1M vectors. The observations table is separate from the hypertables (it holds one embedding row per pseudonymized author per day of activity, not one per observation), so the vector count grows more slowly than raw observation count. pgvector's HNSW index handles this scale without measurable latency degradation.

The critical insight is that the migration threshold is **defined and observable before it is reached**: HNSW index rebuild times, ANN query p99 latency, and index size are all directly measurable. This means the migration decision can be made on runtime data rather than architectural speculation. Premature migration to Qdrant adds operational complexity (a second stateful service, separate backup coordination, gRPC client in the NestJS service layer) before that complexity is warranted.

The embeddings table schema is designed with migration in mind: embeddings are stored in a dedicated table (`author_embeddings`, `content_embeddings`) that is not entangled with the hypertables. Exporting embeddings to Qdrant at migration time is a bounded data pipeline task, not a full database migration.

## Decision

Start with **pgvector** for all ANN vector storage and search. Keep pgvector until the embeddings table exceeds approximately **10 million vectors** or until HNSW index rebuild times or ANN query p99 latency breach acceptable thresholds. At that point, migrate to **Qdrant** as the vector search service while retaining PostgreSQL (without pgvector indexes) for the relational embedding metadata.

The migration trigger criteria are:

- Embeddings table row count exceeds 10M; OR
- HNSW index rebuild exceeds 2 hours (preventing routine maintenance windows); OR
- ANN query p99 latency exceeds 200ms under production load.

Monitor all three metrics via Prometheus from deployment. Alert on threshold approach (80% of limit) to provide lead time for migration planning.

## Consequences

### Positive

- At MVP and growth stage, pgvector keeps vector storage co-located with relational data. Backups, transactions, point-in-time recovery, and access control are unified under a single PostgreSQL instance. There is no second stateful service to operate, monitor, or recover.
- PostgreSQL operational knowledge is ubiquitous. The team, any future contributors, and standard PostgreSQL tooling (pgAdmin, psql, pg_dump) work against a single familiar system.
- Eliminating Qdrant at early stage removes a gRPC service dependency, a separate backup coordination requirement, and a separate monitoring surface from the initial deployment.
- The migration trigger is defined quantitatively before implementation begins. This eliminates the ambiguity that typically causes premature infrastructure migrations ("it might not scale") or late ones ("we waited too long").

### Negative

- pgvector HNSW index builds are single-threaded. At large scale (approaching 10M vectors), rebuild times become a maintenance window constraint. This is the primary driver of the migration trigger.
- pgvector does not support distributed vector search natively. If the system must query embeddings across shards (e.g., when Citus sharding is active), vector search must be handled at the application layer by aggregating per-shard results. Qdrant's distributed mode handles this natively.
- When the migration trigger is reached, a data export and re-indexing operation is required. Qdrant's HNSW index must be built from scratch on the exported embedding data. This is a bounded operation but requires a migration window and validation period.

### Neutral

- The embeddings table is architecturally isolated from the hypertables. There is no foreign key entanglement with the time-series data; the linkage is through the pseudonymized author identifier. This isolation means the Qdrant migration is a data pipeline task, not a schema refactor.
- Qdrant's payload filtering capability (filtering ANN results by metadata fields) can be replicated at MVP scale by applying SQL `WHERE` clauses after pgvector ANN search, with acceptable performance on small result sets. At Qdrant migration time, payload filtering can be expressed natively without application-layer post-filtering.
