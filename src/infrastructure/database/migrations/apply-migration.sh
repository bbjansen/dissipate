#!/usr/bin/env bash
# Apply the database migration in the correct order for TimescaleDB:
# 1. Extensions
# 2. ENUMs and tables (via psql, splitting on statement-breakpoint)
# 3. Hypertables (before indexes)
# 4. Indexes
# 5. HNSW indexes
# 6. Retention policies
# 7. Raw payload nulling job
set -euo pipefail

DB_URL="${DATABASE_URL:-postgresql://dissipate:dissipate_dev@localhost:5432/dissipate_dev}"
MIGRATIONS_DIR="$(cd "$(dirname "$0")" && pwd)"

echo "==> Applying to: $DB_URL"

echo "==> Step 1: Extensions"
psql "$DB_URL" -f "$MIGRATIONS_DIR/0001_extensions.sql"

echo "==> Step 2: Tables, ENUMs, FKs"
# Split migration file on statement-breakpoint and apply each statement
# excluding CREATE INDEX statements (those come after hypertable creation)
python3 - "$MIGRATIONS_DIR/0000_cooing_rawhide_kid.sql" "$DB_URL" << 'PYEOF'
import sys, subprocess

migration_file = sys.argv[1]
db_url = sys.argv[2]

with open(migration_file, 'r') as f:
    content = f.read()

# Split on drizzle statement-breakpoint marker
statements = content.split('--> statement-breakpoint')

tables_and_types = []
indexes = []

for stmt in statements:
    stmt = stmt.strip()
    if not stmt:
        continue
    if stmt.startswith('CREATE INDEX') or stmt.startswith('CREATE UNIQUE INDEX'):
        indexes.append(stmt)
    else:
        tables_and_types.append(stmt)

# Apply tables and types
for stmt in tables_and_types:
    result = subprocess.run(
        ['psql', db_url, '-c', stmt],
        capture_output=True, text=True
    )
    if result.returncode != 0:
        print(f"ERROR on statement:\n{stmt[:200]}\n{result.stderr}")
        sys.exit(1)
    print(f"OK: {stmt[:80].strip()}")

print("\n==> Step 3: Hypertables")
hypertable_sql = """
SELECT create_hypertable(
  'observations',
  by_range('observed_at', INTERVAL '7 days'),
  if_not_exists => TRUE
);
SELECT create_hypertable(
  'events_log',
  by_range('received_at', INTERVAL '1 day'),
  if_not_exists => TRUE
);
"""
result = subprocess.run(
    ['psql', db_url, '-c', hypertable_sql],
    capture_output=True, text=True
)
if result.returncode != 0:
    print(f"ERROR creating hypertables:\n{result.stderr}")
    sys.exit(1)
print("Hypertables created")

print("\n==> Step 4: Indexes")
for stmt in indexes:
    result = subprocess.run(
        ['psql', db_url, '-c', stmt],
        capture_output=True, text=True
    )
    if result.returncode != 0:
        print(f"ERROR on index:\n{stmt[:200]}\n{result.stderr}")
        sys.exit(1)
    print(f"OK: {stmt[:80].strip()}")
PYEOF

echo "==> Step 5: DP epsilon ledger (Finding #7) + collector key lookup hash (Finding #12)"
psql "$DB_URL" -f "$MIGRATIONS_DIR/0009_dp_epsilon_ledger.sql"

echo "==> Migration applied successfully"
