#!/usr/bin/env bash
# scripts/security/rotate-secrets.sh
# -----------------------------------------------------------------------------
# Regenerate every locally-rotatable secret used by Dissipate, write them
# to .env and ./secrets/, and print a summary of EXTERNAL rotations that
# the operator must still perform out-of-band (X OAuth console, KMS, etc.).
#
# Created in response to the 2026-05-21 security audit (CRITICAL #3, #12).
# See docs/security/SECRET-ROTATION-2026-05-21.md for the full procedure.
#
# Usage:
#   scripts/security/rotate-secrets.sh           # writes .env + secrets/, refuses to overwrite
#   scripts/security/rotate-secrets.sh --force   # overwrite existing .env + secrets/
#   scripts/security/rotate-secrets.sh --dry-run # print what would change, modify nothing
#
# Output:
#   - ./.env                              all newly-generated secrets (gitignored)
#   - ./secrets/jwt-private.pem           RSA 4096-bit private key (gitignored)
#   - ./secrets/jwt-public.pem            matching public key (gitignored)
#
# Idempotency: run with --force to rotate; default refuses to clobber so an
# accidental re-run does not silently invalidate live tokens.
# -----------------------------------------------------------------------------
set -euo pipefail

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
ENV_FILE="${REPO_ROOT}/.env"
SECRETS_DIR="${REPO_ROOT}/secrets"
JWT_PRIVATE="${SECRETS_DIR}/jwt-private.pem"
JWT_PUBLIC="${SECRETS_DIR}/jwt-public.pem"
TEMPLATE="${REPO_ROOT}/.env.example"

FORCE=0
DRY_RUN=0
for arg in "$@"; do
  case "$arg" in
    --force)   FORCE=1 ;;
    --dry-run) DRY_RUN=1 ;;
    -h|--help) sed -n '2,30p' "$0"; exit 0 ;;
    *) echo "Unknown arg: $arg" >&2; exit 64 ;;
  esac
done

require() {
  command -v "$1" >/dev/null 2>&1 || { echo "missing dependency: $1" >&2; exit 69; }
}
require openssl
require python3

# --- Pre-flight: refuse to clobber unless --force ----------------------------
if [[ "$DRY_RUN" -eq 0 ]]; then
  for path in "$ENV_FILE" "$JWT_PRIVATE" "$JWT_PUBLIC"; do
    if [[ -e "$path" && "$FORCE" -eq 0 ]]; then
      echo "ERROR: $path already exists. Re-run with --force to rotate." >&2
      exit 73
    fi
  done
fi

# --- Verify .env.example exists (we use it for the variable inventory) -------
if [[ ! -f "$TEMPLATE" ]]; then
  echo "ERROR: $TEMPLATE not found. Cannot determine which variables to populate." >&2
  exit 66
fi

# --- Generators --------------------------------------------------------------
gen_hex32()   { openssl rand -hex 32; }              # 64 hex chars = 256 bits
gen_b64_32()  { openssl rand -base64 32 | tr -d '\n'; }
gen_pw()      { openssl rand -base64 24 | tr -d '\n' | tr '/+' '_-'; }
gen_collector_key() { openssl rand -hex 32; }
sha256_hex() {
  # Stdin -> SHA-256 hex. Cross-platform (mac/linux).
  python3 -c "import hashlib,sys; print(hashlib.sha256(sys.stdin.buffer.read()).hexdigest())"
}

POSTGRES_PASSWORD_NEW=$(gen_pw)
RABBIT_PASSWORD_NEW=$(gen_pw)
REDIS_AUTH_TOKEN_NEW=$(gen_hex32)
HMAC_SERVER_KEY_NEW=$(gen_hex32)
TOKEN_ENCRYPTION_KEY_NEW=$(gen_b64_32)
COLLECTOR_API_KEY_NEW=$(gen_collector_key)
COLLECTOR_HASH_NEW=$(printf '%s' "$COLLECTOR_API_KEY_NEW" | sha256_hex)
EXTENSION_HMAC_KEY_NEW=$(gen_hex32)

if [[ "$DRY_RUN" -eq 1 ]]; then
  echo "DRY RUN — no files written. Would generate:"
  echo "  POSTGRES_PASSWORD       (24-byte base64)"
  echo "  RABBITMQ_DEFAULT_PASS   (24-byte base64)"
  echo "  REDIS_AUTH_TOKEN        (256-bit hex)"
  echo "  HMAC_SERVER_KEY         (256-bit hex)"
  echo "  TOKEN_ENCRYPTION_KEY    (256-bit base64)"
  echo "  COLLECTOR_API_KEY       (256-bit hex)"
  echo "  COLLECTOR_HASH          (SHA-256 of COLLECTOR_API_KEY)"
  echo "  EXTENSION_HMAC_KEY      (256-bit hex)"
  echo "  RSA 4096-bit JWT keypair at $JWT_PRIVATE / $JWT_PUBLIC"
  exit 0
fi

# --- Write secrets directory ------------------------------------------------
mkdir -p "$SECRETS_DIR"
chmod 0700 "$SECRETS_DIR"

# --- RSA 4096-bit JWT keypair ------------------------------------------------
openssl genpkey -algorithm RSA -pkeyopt rsa_keygen_bits:4096 -out "$JWT_PRIVATE" 2>/dev/null
openssl rsa -in "$JWT_PRIVATE" -pubout -out "$JWT_PUBLIC" 2>/dev/null
chmod 0600 "$JWT_PRIVATE"
chmod 0644 "$JWT_PUBLIC"

# --- Render .env -------------------------------------------------------------
DB_URL="postgresql://dissipate:${POSTGRES_PASSWORD_NEW}@localhost:5432/dissipate_dev"
TEST_DB_URL="postgresql://dissipate:${POSTGRES_PASSWORD_NEW}@localhost:5432/dissipate_test"
RABBIT_URL="amqp://dissipate:${RABBIT_PASSWORD_NEW}@localhost:5672"

cat > "$ENV_FILE" <<EOF
# .env — generated $(date -u +%Y-%m-%dT%H:%M:%SZ) by scripts/security/rotate-secrets.sh
# THIS FILE IS GITIGNORED. Do not commit it.

POSTGRES_HOST=localhost
POSTGRES_PORT=5432
POSTGRES_DB=dissipate
POSTGRES_USER=dissipate
POSTGRES_PASSWORD=${POSTGRES_PASSWORD_NEW}
DATABASE_URL=${DB_URL}
TEST_DATABASE_URL=${TEST_DB_URL}

REDIS_URL=redis://localhost:6379
REDIS_AUTH_TOKEN=${REDIS_AUTH_TOKEN_NEW}

RABBITMQ_URL=${RABBIT_URL}
RABBITMQ_DEFAULT_USER=dissipate
RABBITMQ_DEFAULT_PASS=${RABBIT_PASSWORD_NEW}
RABBITMQ_DEFAULT_VHOST=dissipate

HMAC_SERVER_KEY=${HMAC_SERVER_KEY_NEW}
TOKEN_ENCRYPTION_KEY=${TOKEN_ENCRYPTION_KEY_NEW}

JWT_PRIVATE_KEY_PATH=${JWT_PRIVATE}
JWT_PUBLIC_KEY_PATH=${JWT_PUBLIC}
JWT_PRIVATE_KEY=
JWT_PUBLIC_KEY=
JWT_ISSUER=dissipate
JWT_AUDIENCE=dissipate-api

# X OAuth: MUST be reissued at developer.x.com and pasted in by hand.
X_OAUTH_CLIENT_ID=
X_OAUTH_CLIENT_SECRET=
X_OAUTH_CALLBACK_URL=http://localhost:3000/auth/x/callback

# Collector: COLLECTOR_API_KEY is given to the collector; COLLECTOR_HASH
# is the SHA-256 the API stores in the collectors table.
COLLECTOR_API_KEY=${COLLECTOR_API_KEY_NEW}
COLLECTOR_HASH=${COLLECTOR_HASH_NEW}

API_PORT=3000
WS_GATEWAY_PORT=3001
API_CORS_ORIGINS=http://localhost:3000,http://localhost:3001

ANTHROPIC_API_KEY=
OPENAI_API_KEY=
OLLAMA_URL=http://localhost:11434

EXTENSION_HMAC_KEY=${EXTENSION_HMAC_KEY_NEW}

PGBOUNCER_POOL_MODE=transaction
PGBOUNCER_MAX_CLIENT_CONN=1000
PGBOUNCER_DEFAULT_POOL_SIZE=20
EOF
chmod 0600 "$ENV_FILE"

cat <<EOF
Rotated secrets:
  $ENV_FILE                   (mode 0600)
  $JWT_PRIVATE                (mode 0600)
  $JWT_PUBLIC                 (mode 0644)

EXTERNAL ROTATIONS still required (cannot be done locally):
  1. X (Twitter) OAuth client_secret — regenerate at
     https://developer.x.com/portal -> Project -> Keys & Tokens.
     Paste the new values into $ENV_FILE (X_OAUTH_CLIENT_ID,
     X_OAUTH_CLIENT_SECRET).
  2. Re-acquire per-account browser cookies — old data/cookies/*.json
     are burned, the accounts must log in again so the collector can
     persist fresh cookies (writer now applies chmod 0600).
  3. Update K8s Secrets in any non-local cluster:
       kubectl -n dissipate-data create secret generic postgres-credentials \\
         --from-literal=password=\$POSTGRES_PASSWORD --dry-run=client -o yaml | \\
         kubectl apply -f -
     (Repeat for hmac-key, token-encryption-key, jwt-private-key, etc.)
  4. Audit access logs from the period the old secrets were committed:
     anyone with repo read access could have exfiltrated them.

See docs/security/SECRET-ROTATION-2026-05-21.md for the full checklist.
EOF
