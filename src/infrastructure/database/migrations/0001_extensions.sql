-- src/infrastructure/database/migrations/0001_extensions.sql
-- Run once on any new PostgreSQL instance before applying Drizzle migrations.
-- These extensions must exist before CREATE TABLE statements that reference
-- their types (vector) or functions (gen_random_uuid via pgcrypto).
CREATE EXTENSION IF NOT EXISTS timescaledb;
CREATE EXTENSION IF NOT EXISTS vector;        -- pgvector >= 0.7.0
CREATE EXTENSION IF NOT EXISTS pg_trgm;       -- trigram similarity for GIN indexes
CREATE EXTENSION IF NOT EXISTS btree_gin;     -- GIN indexes on scalar types
CREATE EXTENSION IF NOT EXISTS pgcrypto;      -- gen_random_uuid()
