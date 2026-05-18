-- infra/docker-compose/init/postgres/01-init.sql
-- Extensions only — tables are created by Drizzle migrations (drizzle-kit migrate)

CREATE EXTENSION IF NOT EXISTS timescaledb;
CREATE EXTENSION IF NOT EXISTS vector;
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS pg_trgm;

-- ============================================================
-- Database roles for each service (connection pool users)
-- ============================================================
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'dissipate_ingest') THEN
        CREATE ROLE dissipate_ingest LOGIN PASSWORD 'dev_ingest_password';
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'dissipate_worker') THEN
        CREATE ROLE dissipate_worker LOGIN PASSWORD 'dev_worker_password';
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'dissipate_api') THEN
        CREATE ROLE dissipate_api LOGIN PASSWORD 'dev_api_password';
    END IF;
END
$$;
