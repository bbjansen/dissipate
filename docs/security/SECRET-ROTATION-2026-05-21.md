# Secret Rotation — 2026-05-21

Triggered by the 2026-05-21 security audit (`docs/audits/2026-05-21-security-audit.md`),
findings CRITICAL #3 (Hardcoded Secrets in Git History) and CRITICAL #12
(Cookie Files Plaintext with 644 Permissions).

## Status

Every secret previously committed to this repository — directly or transitively
via `docker-compose.dev.yml`, `data/cookies/*.json`, `data/hmac-key.bin`, and
`services/data-collector/config.yaml` — must be considered **compromised**.
Anyone with read access to the repo (or any clone, fork, mirror, or CI cache
of it) could have exfiltrated them. They are burned.

This document is the checklist for replacing them. It is split into:

1. **Local rotation** — fully scripted, run `scripts/security/rotate-secrets.sh`.
2. **External rotation** — manual steps the rotation script cannot perform.
3. **History remediation** — deferred decision (see end).

---

## 1. Local rotation (scripted)

```bash
# From repo root. Refuses to clobber an existing .env unless --force.
scripts/security/rotate-secrets.sh           # fresh setup
scripts/security/rotate-secrets.sh --force   # rotate over existing .env
scripts/security/rotate-secrets.sh --dry-run # preview only
```

The script generates and writes to `.env` (gitignored) and `./secrets/`
(gitignored):

| Variable                   | Format                       | Generator                  |
| -------------------------- | ---------------------------- | -------------------------- |
| `POSTGRES_PASSWORD`        | URL-safe base64, 24B         | `openssl rand -base64 24`  |
| `RABBITMQ_DEFAULT_PASS`    | URL-safe base64, 24B         | `openssl rand -base64 24`  |
| `REDIS_AUTH_TOKEN`         | 64 hex chars (256-bit)       | `openssl rand -hex 32`     |
| `HMAC_SERVER_KEY`          | 64 hex chars (256-bit)       | `openssl rand -hex 32`     |
| `TOKEN_ENCRYPTION_KEY`     | base64, 32B (256-bit)        | `openssl rand -base64 32`  |
| `COLLECTOR_API_KEY`        | 64 hex chars (256-bit)       | `openssl rand -hex 32`     |
| `COLLECTOR_HASH`           | SHA-256(`COLLECTOR_API_KEY`) | python3 hashlib            |
| `EXTENSION_HMAC_KEY`       | 64 hex chars (256-bit)       | `openssl rand -hex 32`     |
| RSA JWT keypair (4096-bit) | PEM                          | `openssl genpkey RSA 4096` |

The script writes `.env` with mode `0600` and `secrets/jwt-private.pem` with
mode `0600`.

---

## 2. External rotation (manual)

These steps cannot be done from inside the repo — schedule them with the
operator who has the relevant console access.

### 2.1 X (Twitter) OAuth — REQUIRED, BLOCKING

1. Sign in at <https://developer.x.com/portal>.
2. Navigate to the Dissipate Project → App → **Keys and Tokens**.
3. **Regenerate** the OAuth 2.0 Client ID and Client Secret.
4. **Regenerate** the OAuth 1.0a Consumer Keys (if used).
5. Copy the new `client_id` and `client_secret` into `.env`:
   ```
   X_OAUTH_CLIENT_ID=...
   X_OAUTH_CLIENT_SECRET=...
   ```
6. Update the K8s Secret in every environment:
   ```bash
   kubectl -n dissipate-api create secret generic x-oauth-credentials \
     --from-literal=client_id="$X_OAUTH_CLIENT_ID" \
     --from-literal=client_secret="$X_OAUTH_CLIENT_SECRET" \
     --dry-run=client -o yaml | kubectl apply -f -
   ```
7. Restart the API and data-collector pods so they pick up new credentials.
8. Verify a fresh OAuth flow end-to-end.

The old credentials remain valid until X revokes them on regeneration —
test that the new ones work BEFORE removing the old `.env` line.

### 2.2 Per-account browser cookies — REQUIRED, BLOCKING

Every cookie file under `data/cookies/account-*.json` was world-readable
plaintext. Treat each as a stolen session token.

The data-collector worktree carries committed cookie jars at
`services/data-collector/data/cookies/account-{1,2,3}.json` that were
untracked from git (`git rm --cached`) in the follow-up commit
`fix(security): untrack live cookie jars and HMAC key (CRITICAL-3)`.
The files remain on disk for an orderly handover but are burned and must
be reissued. The `.gitignore` rule `services/*/data/cookies/` blocks them
from being re-added accidentally.

1. Sign each account out from X (browser) to invalidate the captured cookies
   on the X side — do this for **account-1**, **account-2**, and **account-3**.
2. Delete the local cookie files:
   `rm -f services/data-collector/data/cookies/account-*.json`.
3. Re-acquire cookies by logging in via the data-collector's login flow,
   once per account.
4. The collector writes new cookie files with `chmod 0600` after every write
   (the writer was hardened as part of this rotation — see the collector
   `cookie_store` module).

### 2.2a Data-collector HMAC key — REQUIRED, BLOCKING

`services/data-collector/data/hmac-key.bin` was committed to git and is
therefore burned. It was untracked (`git rm --cached`) in the same follow-up
commit referenced above; the `.gitignore` rule `data/hmac-key.bin` and the
service-local `services/data-collector/.gitignore` block it from being
re-added.

The data-collector's `collect`, `daemon`, and `graph-sync` commands now
require the HMAC key to be supplied via the `HMAC_KEY_ACTIVE` environment
variable (64 hex chars, 32 bytes) — the legacy on-disk `hmac-key.bin` is no
longer read. Operators must:

1. Generate a fresh key: `openssl rand -hex 32`.
2. Set it in the operator's secret manager / `.env`:
   `HMAC_KEY_ACTIVE=<new-64-hex>`.
3. (Optional) During staged rollout, set the previous key as well so the
   server can verify in-flight messages:
   `HMAC_KEY_PREVIOUS=<old-64-hex>`.
4. Delete the on-disk file once no longer referenced:
   `rm -f services/data-collector/data/hmac-key.bin`.
5. Roll out (`kubectl rollout restart`) every consumer that verifies these
   HMACs (the API ingestion service consumes the keyring via
   `HMAC_KEY_ACTIVE` + `HMAC_KEY_PREVIOUS` — see `libs/crypto/src/hmac-keyring.ts`).

### 2.2b Data-collector config.yaml — REQUIRED

`services/data-collector/config.yaml` was committed with a real
`collectorHash`. It was untracked (`git rm --cached`); a checked-in
`config.example.yaml` is the canonical template, and the .gitignore rule
`services/*/config.yaml` (with `!services/*/config.example.yaml`)
prevents re-adding the real file.

1. Treat the committed `collectorHash` as compromised — the corresponding
   `COLLECTOR_API_KEY` must be regenerated. `scripts/security/rotate-secrets.sh`
   does this automatically and writes `COLLECTOR_HASH=sha256(api_key)` to
   `.env`.
2. Operators starting from a fresh clone copy
   `services/data-collector/config.example.yaml` to
   `services/data-collector/config.yaml` and fill in the real
   `collectorHash` (or load it via env substitution at deploy time).

### 2.3 K8s Secrets in non-local clusters

For each cluster (`staging`, `prod`):

```bash
# Re-create every Secret with values from the freshly-rotated .env.
NS=dissipate-data
kubectl -n $NS create secret generic postgres-credentials \
  --from-literal=password="$POSTGRES_PASSWORD" \
  --dry-run=client -o yaml | kubectl apply -f -

kubectl -n $NS create secret generic hmac-key \
  --from-literal=key.bin="$HMAC_SERVER_KEY" \
  --dry-run=client -o yaml | kubectl apply -f -

kubectl -n $NS create secret generic token-encryption-key \
  --from-literal=key="$TOKEN_ENCRYPTION_KEY" \
  --dry-run=client -o yaml | kubectl apply -f -

NS=dissipate-api
kubectl -n $NS create secret generic jwt-signing-key \
  --from-file=private.pem=./secrets/jwt-private.pem \
  --from-file=public.pem=./secrets/jwt-public.pem \
  --dry-run=client -o yaml | kubectl apply -f -

kubectl -n $NS create secret generic collector-credentials \
  --from-literal=hash="$COLLECTOR_HASH" \
  --dry-run=client -o yaml | kubectl apply -f -
```

After applying:

```bash
kubectl -n dissipate-api rollout restart deployment/api deployment/ws-gateway
kubectl -n dissipate-data rollout restart deployment/data-collector
```

### 2.4 Access-log audit

For the time window between the first commit of any of the burned secrets
and the rotation completion:

1. Pull repo access logs (GitHub Audit Log → "git.clone" + "git.fetch").
2. Identify any user/IP that fetched while secrets were present.
3. Cross-reference X API access logs for anomalous activity using the burned
   OAuth client_secret.
4. Cross-reference Postgres connection logs for connections using the old
   password.

If any unexpected access is found, escalate per the incident-response runbook.

---

## 3. History remediation (DEFERRED)

The compromised secrets are still readable in past commits via `git log -p`
and `git show <sha>`. Rotating them in `HEAD` does not erase the historical
exposure.

**Two options:**

- **Accept exposure** — the secrets are now invalid (post-rotation), so
  reading them from history yields nothing useful. Lowest disruption.
- **Rewrite history** — `git filter-repo --invert-paths --path <file>` over
  the affected paths, followed by a coordinated force-push and re-clone by
  every contributor. High disruption, breaks every open branch/PR.

**Decision-maker:** repository owner + security lead, after polling all
contributors with open work. NOT to be taken unilaterally by an agent.

This document does **not** authorize history rewrite. If chosen, file a
follow-up issue covering:

1. Freeze writes to `main` and all feature branches.
2. List every contributor with outstanding local work; collect bundles.
3. Run `git filter-repo` on the canonical mirror.
4. Force-push; instruct contributors to re-clone (not rebase).
5. Recompute any signed tag/release artifacts.

---

## Verification

After rotation, run:

```bash
# 1. Confirm no secret files are tracked, including the data-collector residuals.
git ls-files | grep -E '(\.env$|cookies/|hmac-key\.bin|/secrets/|services/data-collector/config\.yaml$)' && echo "FAIL: tracked secrets" || echo "OK"

# 2. Confirm compose stacks fail-loud on a missing var.
unset POSTGRES_PASSWORD
docker compose -f docker-compose.yml config 2>&1 | grep -q 'POSTGRES_PASSWORD must be set' && echo "OK: fail-loud" || echo "FAIL: silent default"

# 3. Confirm no high-entropy hex blobs in tracked production source.
node scripts/privacy-checks/no-hmac-keys.js

# 4. Confirm .env is gitignored.
echo 'placeholder' >> .env
git status --porcelain .env | grep -q '^' && echo "FAIL: .env tracked" || echo "OK: .env ignored"
```

---

## References

- `docs/audits/2026-05-21-security-audit.md` — original findings
- `scripts/security/rotate-secrets.sh` — rotation script
- `.env.example` — variable inventory
- `.gitignore` — secret-file ignore rules
