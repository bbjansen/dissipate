#!/usr/bin/env bash
# infra/docker-compose/init/postgres/02-grafana-readonly-user.sh
#
# Audit 2026-05-21 HIGH-19: Grafana connects to Postgres as a dedicated,
# read-only user — NEVER share the API/worker role. The Grafana datasource YAML
# references this user; the password is read from the GRAFANA_POSTGRES_PASSWORD
# env var injected by docker-compose into the Postgres container.
#
# Any file with `.sh` suffix in /docker-entrypoint-initdb.d is executed by the
# postgres entrypoint on the first start of an empty data directory. This
# script is idempotent — ALTER ROLE refreshes the password if the role exists.

set -euo pipefail

if [[ -z "${GRAFANA_POSTGRES_PASSWORD:-}" ]]; then
    echo "FATAL: GRAFANA_POSTGRES_PASSWORD must be set on the Postgres container — refusing to create grafana_readonly with an empty password." >&2
    exit 1
fi

# Single psql invocation. We escape single quotes for safe SQL string literal.
escaped_password=${GRAFANA_POSTGRES_PASSWORD//\'/\'\'}

psql --variable=ON_ERROR_STOP=1 \
     --username "$POSTGRES_USER" \
     --dbname "$POSTGRES_DB" <<SQL
SET dissipate.grafana_password = '${escaped_password}';

DO \$do\$
DECLARE
    grafana_password text := current_setting('dissipate.grafana_password', true);
BEGIN
    IF grafana_password IS NULL OR grafana_password = '' THEN
        RAISE EXCEPTION 'dissipate.grafana_password GUC is empty — refusing to create grafana_readonly.';
    END IF;

    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'grafana_readonly') THEN
        EXECUTE format('CREATE ROLE grafana_readonly LOGIN PASSWORD %L', grafana_password);
    ELSE
        EXECUTE format('ALTER ROLE grafana_readonly WITH LOGIN PASSWORD %L', grafana_password);
    END IF;
END
\$do\$;

-- Connect privilege on the current database.
DO \$do\$
BEGIN
    EXECUTE format('GRANT CONNECT ON DATABASE %I TO grafana_readonly', current_database());
END
\$do\$;

-- Schema usage. Grafana queries public.* tables; reads only.
GRANT USAGE ON SCHEMA public TO grafana_readonly;
REVOKE CREATE ON SCHEMA public FROM grafana_readonly;

-- SELECT on every existing table/view/sequence in public.
GRANT SELECT ON ALL TABLES IN SCHEMA public TO grafana_readonly;
GRANT SELECT ON ALL SEQUENCES IN SCHEMA public TO grafana_readonly;

-- Future tables created by the dissipate owner inherit SELECT for Grafana.
ALTER DEFAULT PRIVILEGES IN SCHEMA public
    GRANT SELECT ON TABLES TO grafana_readonly;
ALTER DEFAULT PRIVILEGES IN SCHEMA public
    GRANT SELECT ON SEQUENCES TO grafana_readonly;

-- Defence in depth: explicitly revoke writes on every existing object.
REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER
    ON ALL TABLES IN SCHEMA public
    FROM grafana_readonly;

-- Connection limit prevents dashboards from monopolising the pool.
ALTER ROLE grafana_readonly CONNECTION LIMIT 10;

-- Statement timeouts — kill long-running dashboard queries.
ALTER ROLE grafana_readonly SET statement_timeout = '30s';
ALTER ROLE grafana_readonly SET lock_timeout = '5s';
ALTER ROLE grafana_readonly SET idle_in_transaction_session_timeout = '60s';
SQL

echo "grafana_readonly role provisioned (read-only on schema public)."
