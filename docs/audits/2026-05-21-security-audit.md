# Security Audit Report

**Date:** 2026-05-21
**Scope:** Full platform — API, extension, workers, infrastructure, dependencies
**Agents:** 10 parallel Opus-class security auditors

---

## Executive Summary

| Severity | Count   | Deduplicated  |
| -------- | ------- | ------------- |
| CRITICAL | ~25 raw | **14 unique** |
| HIGH     | ~50 raw | **28 unique** |
| MEDIUM   | ~65 raw | **35 unique** |

Many findings were flagged by multiple auditors. Deduplicated counts reflect unique issues.

---

## CRITICAL Findings (14 — Immediate Action Required)

### 1. CORS Wildcard with Credentials

`apps/api/src/main.ts:16` — `origin: true` + `credentials: true` allows any website to make authenticated cross-origin requests.

### 2. @Public() on 20+ Data Endpoints

Stats, accounts, entities, network, campaigns, alerts, privacy, evidence, config, reports controllers all unauthenticated. Adversaries can see their own detection status.

### 3. Hardcoded Secrets in Git History

RSA private key, X OAuth secret, token encryption key in `docker-compose.dev.yml`. Live X auth tokens in `data/cookies/`. HMAC key in `data/hmac-key.bin`. Collector hash in `config.yaml`.

### 4. Next.js CVE-2025-29927 (Middleware Auth Bypass)

`apps/dashboard/package.json` — Next.js 14.2.3. Actively exploited vulnerability with public PoC.

### 5. JWT Token Exfiltration via API URL Redirect

Content script can send SET_API_BASE_URL to redirect API calls (including JWT) to attacker server. No sender validation on chrome.runtime.onMessage.

### 6. DP Noise Uses Math.random() (Not CSPRNG)

`extension/src/background/dp-noise.ts:22` — Predictable PRNG negates differential privacy guarantee.

### 7. No Epsilon Budget Tracking

Every observation reuses dp_epsilon=0.5 without composition accounting. Privacy loss unbounded.

### 8. No Python Lock Files

All 13 services lack lock files. Non-reproducible builds.

### 9. Claude-proxy Unpinned Global Install

`services/claude-proxy/Dockerfile:3` — npm install -g with no version pins.

### 10. Deep Analysis Worker — No Schema Validation

`services/deep-analysis/worker.py:232` — Raw json.loads() with zero Pydantic validation. Prompt injection risk.

### 11. Single God-Mode RabbitMQ User

All services share one user with full permissions.

### 12. Cookie Files Plaintext with 644 Permissions

X auth tokens stored as world-readable plaintext JSON.

### 13. BatchShieldAuditDto No Array Size Limit

No @ArrayMaxSize(). Single request can POST millions of audit events.

### 14. Privacy Endpoint Fully Public

POST /v1/privacy/objection accepts anonymous submissions without rate limiting.

---

## HIGH Findings (28 unique)

| #   | Area      | Issue                                                  |
| --- | --------- | ------------------------------------------------------ |
| 1   | Auth      | No rate limiting on login (100 req/60s too permissive) |
| 2   | Auth      | No account lockout on failed attempts                  |
| 3   | Auth      | Refresh token in body, not HttpOnly cookie             |
| 4   | Auth      | No security headers (Helmet)                           |
| 5   | Auth      | JWT keys configured as optional                        |
| 6   | Extension | chrome.runtime.onMessage ignores sender identity       |
| 7   | Extension | SET_API_BASE_URL no domain validation                  |
| 8   | Extension | SET_JWT_TOKEN no validation                            |
| 9   | Extension | HMAC key stored as extractable bytes in local storage  |
| 10  | Crypto    | No HMAC key rotation mechanism                         |
| 11  | Crypto    | scrypt below OWASP minimum (N=16384 vs N=131072)       |
| 12  | Crypto    | Collector API key timing attack via SQL comparison     |
| 13  | Crypto    | Embedding DP uses Gaussian not Laplace per ADR         |
| 14  | Crypto    | Embeddings noised server-side, not on-device per ADR   |
| 15  | Infra     | Grafana anonymous admin access + password "admin"      |
| 16  | Infra     | Redis instances have no authentication                 |
| 17  | Infra     | RabbitMQ management UI exposed on all interfaces       |
| 18  | Infra     | data-collector config.yaml tracked in git              |
| 19  | Infra     | Grafana Postgres datasource hardcoded credentials      |
| 20  | Supply    | Vite 5.4.10 CVE-2025-30208 (arbitrary file read)       |
| 21  | Supply    | Docker base images not pinned to digest                |
| 22  | Supply    | NestJS version fragmentation (4 versions)              |
| 23  | Supply    | No dependency audit in CI                              |
| 24  | Pipeline  | Hardcoded RabbitMQ credentials across 8+ files         |
| 25  | Pipeline  | No message authentication/signing                      |
| 26  | Pipeline  | No message replay protection                           |
| 27  | Pipeline  | Cognitive worker early ack risks message loss          |
| 28  | Data      | GDPR deletion cascade incomplete (6+ tables missed)    |

---

## MEDIUM Findings (35 unique, key items)

- Investigations controller missing DTO validation
- SSRF via media download in CLIP/stego workers
- sql.raw() with period param (defense-in-depth)
- TAXII header injection via addedAfter query param
- ReDoS risk in feed filter wildcardToRegex
- WebSocket gateway no connection/rate limits
- Campaign detection loads 500K edges into memory
- LLM rate limiter defaults to unlimited RPM
- Handle resolver stores 50K raw handles (reverses pseudonymization)
- No TLS on AMQP connections
- No queue length limits in RabbitMQ
- Docker containers run as root
- K8s manifests lack security contexts
- Extension postMessage uses wildcard origin
- CLIP embeddings stored without DP noise
- Outbox table injectable (no payload validation)
- Extension text_excerpt in local SQLite unencrypted

---

## Positive Findings

- JWT algorithm pinned to RS256 (no confusion attack)
- Constant-time password comparison via timingSafeEqual
- AES-256-GCM for X OAuth tokens at rest
- K8s network policies with default-deny-all
- SQL properly parameterized throughout
- No dynamic code execution or innerHTML found
- DOM manipulation uses textContent (XSS safe)
- Prompt injection defense with sanitize_text()
- dp_epsilon NOT NULL enforced at schema + DTO + CI level
- HMAC format validation on ingestion

---

## Priority Remediation Order

### Immediate (this week)

1. Fix CORS origin allowlist
2. Remove @Public() from data endpoints
3. Update Next.js to >=14.2.25
4. Add sender validation to chrome.runtime.onMessage
5. Replace Math.random() with crypto.getRandomValues() in dp-noise.ts
6. Add @ArrayMaxSize to BatchShieldAuditDto
7. Rotate all committed secrets

### Short-term (this sprint)

8. Add @fastify/helmet for security headers
9. Add dedicated throttle on auth endpoints
10. Add Pydantic validation to deep-analysis worker
11. Pin Python dependencies with lock files
12. Update Vite to >=5.4.12
13. Add media download size limits (SSRF)
14. Create per-service RabbitMQ users

### Medium-term

15. Implement HttpOnly cookie refresh tokens
16. Implement epsilon budget tracking
17. Extend GDPR deletion cascade
18. Add AMQP TLS
19. Add message signing/authentication
20. Container security (non-root, security contexts)
