# ADR-018: API Authentication Strategy

**Date**: 2026-05-17
**Status**: Accepted
**Deciders**: Dissipate Core Team
**Category**: Technical

## Context

Dissipate exposes three functionally distinct API surfaces to three distinct client types, and each pairing has a different threat model, session lifecycle, and integration context.

**Collector API** — the browser extension submits pseudonymized observations to the ingestion API. The extension is not a traditional web application: it runs across multiple service worker restarts, browser suspensions, and reboots. Service workers have no persistent memory across process boundaries; a short-lived credential stored in memory at service worker startup is lost when the service worker terminates. The extension cannot maintain a user session in the HTTP sense — there is no user present and no browser context to renew a token interactively. The credential must survive indefinitely without a renewal step, and it must be usable by a non-human process with no access to a user agent.

**Dashboard (Analyst/Guardian)** — human analysts and organization guardians authenticate to the web dashboard via browser sessions. This is a conventional authenticated user session with standard security expectations: credentials expire, refresh is automatic while the user is active, and the session terminates on logout or inactivity. Analysts operate across multiple API pods in the Kubernetes cluster; session state must not be tied to a single pod.

**Enterprise API** — machine-to-machine access for subscribers consuming export, STIX/TAXII, and bulk intelligence endpoints. Enterprise callers are automated systems that may rotate credentials on their own schedule without disrupting service. Scope control is critical: an enterprise key must be constrained to only the endpoints and data products the subscriber has licensed.

**Why not a single mechanism for all clients**: a unified auth approach inevitably forces the least secure common denominator onto all clients. Persistent API keys given to analysts create a credential that outlives its session value and becomes a long-lived liability. Short-lived JWTs given to collectors require either a non-existent user session to drive refresh or a background refresh mechanism that can fail silently across service worker restarts. OAuth2 flows given to collectors require browser redirect capability that an extension background process does not have. Each client type has a fundamental constraint — durability for collectors, session expiry for analysts, scope control for enterprise — that is in direct tension with the constraints of the other client types.

**JWT algorithm selection**: HS256 (HMAC-SHA-256) produces a symmetric JWT: any service that can verify the token also holds the secret and can forge tokens. In a multi-pod NestJS deployment, distributing the signing secret to every API pod means any compromised pod can issue arbitrary tokens. RS256 (RSA-SHA-256) is asymmetric: only the auth service holds the private key and signs tokens; all other API pods hold only the public key and verify tokens. A compromised API pod can impersonate the pod's identity, but it cannot forge tokens for other users. The private key surface is reduced to a single service.

**Refresh token storage**: browser-accessible storage (localStorage, sessionStorage, IndexedDB) is readable by any JavaScript executing in the same origin. A stored refresh token in localStorage is recoverable by an XSS payload. An httpOnly cookie is not accessible to JavaScript at all — it is sent automatically by the browser on requests to the same domain but cannot be read or extracted by script. For a refresh token, which has a 7-day lifetime and can be exchanged for an access token without re-authentication, the XSS theft vector is material.

**API key hashing**: storing API keys in plaintext in the database means a database breach immediately yields usable credentials. bcrypt is the standard for password hashing but has a deliberate cost function calibrated for human-scale verification (hundreds of milliseconds per comparison). Dissipate's ingestion API is expected to handle thousands of observations per day from many collectors, with the API key resolved on every request. Applying bcrypt per-request would bound ingestion throughput by the bcrypt cost function rather than by any other system resource. SHA-256 with a server-side salt is not appropriate for password hashing — it is too fast for passwords — but for randomly generated, high-entropy API keys it is appropriate: a brute-force attack on a SHA-256-hashed 32-byte random key is computationally infeasible regardless of hash speed. The design uses constant-time comparison at verification to prevent timing side-channels.

**Enterprise key namespace separation**: collector API keys and enterprise API keys are issued from the same account infrastructure, creating a risk that a collector key is used against export endpoints or that scope escalation is possible. Separate key prefixes (`dsp_col_` for collector/device keys, `dsp_ent_` for enterprise keys) allow the API layer to reject mismatched key types before any database query.

**WebSocket authentication**: the WebSocket upgrade handshake occurs before any application event is processed. Because HTTP cookies are not automatically included in WebSocket upgrades from browser extension contexts, and because the extension already holds an API key, the handshake uses the Socket.IO `auth` object (passed at connection time) to carry the API key. The auth object is evaluated synchronously in the `handleConnection` lifecycle hook; connections without a valid key are disconnected before joining any room or receiving any event. This prevents unauthenticated connections from accumulating in the event loop.

## Decision

Implement three distinct authentication mechanisms, each matched to its client type's security model.

### Mechanism 1: Collector API Keys (Extension → Ingestion API)

API keys are issued at account creation. The raw key is displayed to the user once and never stored in plaintext. The database stores `SHA-256(key || server_salt)`. On each request, the API key is resolved from the `Authorization: Bearer <key>` header or `X-API-Key` header, hashed with the server salt, and compared against the stored hash using a constant-time byte comparison (`crypto.timingSafeEqual`) to prevent timing side-channel attacks.

Key lifecycle:

- Keys are prefixed with `dsp_col_` to identify them as device/collector keys.
- On first use, the key is bound to a `device_fingerprint` derived from the extension's installation UUID and a browser environment hash. Subsequent requests from a different device fingerprint are flagged and may trigger auto-suspension (design spec §15.9).
- Rotation: users can request a new key via the dashboard. The old key has a 24-hour grace period. During grace, both keys are valid; after grace, the old key is revoked.
- Compromise: if a key is observed from more than three distinct device fingerprints within one hour, the key is auto-suspended and the account owner notified.
- Revocation propagates to a Redis cache (`HASH apikey:{hash}` with a 5-minute TTL); cached resolution avoids a database round-trip on every ingestion request.

WebSocket handshake: the extension passes its API key in the Socket.IO `auth` object at connection time (`socket.auth.token`). The `ScorePushbackGateway.handleConnection` hook resolves and validates the key before any room assignment. Invalid or missing keys disconnect the socket immediately.

### Mechanism 2: Analyst/Guardian JWT (Dashboard → Analyst API)

Authentication is a two-token scheme: a short-lived RS256-signed access token and a longer-lived refresh token stored in an httpOnly cookie.

**Access token**:

- Algorithm: RS256. The auth service holds the RSA private key. All API pods hold the RSA public key.
- Lifetime: 15 minutes.
- Claims: `sub` (user UUID), `role` (`analyst` | `guardian` | `admin`), `trust_score_band` (for analysts with access to banded trust views), `iat`, `exp`, `iss`.
- Verification: stateless. API pods verify the signature against the public key without a database or cache lookup on each request.

**Refresh token**:

- Stored as an httpOnly, Secure, SameSite=Strict cookie. Not accessible to JavaScript.
- Lifetime: 7 days.
- The refresh token is single-use: each use issues a new access token and a new refresh token (rotation). The old refresh token is immediately invalidated. Clients that encounter a 401 on an access token must present the refresh token cookie to `POST /v1/auth/refresh` to obtain a new pair. A 401 on the refresh endpoint itself requires re-authentication.
- Refresh tokens are stored as SHA-256 hashes in the database, with the same rationale as API key hashing: a database breach must not yield usable tokens.

**Logout**: invalidates the current refresh token by deleting its database record. Because access tokens are stateless, they remain technically valid until expiry (at most 15 minutes). This is a known tradeoff of stateless JWT verification; the 15-minute lifetime bounds the exposure window.

### Mechanism 3: Enterprise API Keys (Subscriber → Export API)

Enterprise keys are prefixed with `dsp_ent_` and stored as SHA-256 hashes (same mechanism as collector keys). Enterprise keys carry scope claims stored alongside the hash in the database: a list of permitted endpoint namespaces (e.g., `export:stix`, `export:bulk`, `api:campaigns`). The `ApiKeyGuard` resolves the key, verifies the scope against the requested endpoint, and attaches tier metadata to the request for downstream rate limiting.

Key lifecycle:

- Rotation: enterprise keys can be rotated without account disruption. The old key has a configurable grace period (default 24 hours, extendable to 7 days for enterprise subscribers with automated pipelines). During grace, both keys are valid.
- Rate limiting: enforced per key at the tier limit (enterprise default: 1,000 req/sec; adjustable by SLA).
- Revocation: instant via dashboard or API management endpoint; propagates to Redis cache within 5 minutes.

## Consequences

### Positive

- Each mechanism matches the specific security constraints of its client type: collectors get durable credentials that survive service worker lifecycle without any renewal ceremony; analysts get short-lived sessions that limit credential exposure without introducing per-request re-authentication; enterprise subscribers get scoped keys they can rotate independently without interrupting integrations.
- RS256 asymmetric signing limits the JWT private key to a single auth service. All other API pods verify tokens without holding signing capability. A compromised API pod gains nothing it could use to issue tokens.
- httpOnly cookie storage for the refresh token eliminates the primary browser-based theft vector (XSS) for the credential with the longest lifetime.
- SHA-256 hashing of all stored keys and tokens ensures a database breach does not yield immediately usable credentials. Constant-time comparison eliminates timing side-channels at verification.
- Redis-cached key resolution means the ingestion API does not incur a synchronous database query on every observation submission. The 5-minute TTL cache bounds the propagation delay for revocations.
- WebSocket authentication at handshake time prevents unauthenticated sockets from reaching the event loop, reducing the surface for abuse of the score pushback channel.

### Negative

- Three distinct mechanisms materially increase the implementation surface and test matrix. Each mechanism requires its own guard, its own issuance service, its own revocation path, and its own integration tests. A bug in any one path (e.g., a missing constant-time comparison in the enterprise key guard) would not be caught by tests written for the other mechanisms.
- The refresh token single-use rotation policy requires clients to handle 401 responses on the refresh endpoint gracefully and to redirect to re-authentication. Clients that fail to do so silently will appear logged out to users. Dashboard clients must implement this flow correctly to avoid degraded user experience.
- The 15-minute access token lifetime means that an analyst actively working does not notice token expiry (the client silently refreshes), but if the refresh token is also expired or revoked, the analyst is logged out without warning mid-session. Clear error handling and user messaging are required.
- The device fingerprint binding for collector keys adds state that must be managed: the binding record must be created on first use, queried on every subsequent use, and cleaned up on key rotation or revocation. This adds database rows and a lookup path not required by a simpler stateless key check.

### Neutral

- JWT refresh token rotation (single-use) is a security best practice (RFC 9700, OAuth 2.0 Security Best Current Practice, January 2025) but is a behavioral change from non-rotating refresh tokens. Clients that store the refresh token cookie and attempt to reuse it after rotation will receive a 401, which may surface as an unexpected session expiry if clients are not written to handle the rotation flow. Any future client implementation must account for this.
- The RSA key pair for RS256 JWTs must be managed as infrastructure: key generation, rotation schedule, and secure distribution of the public key to all API pods. A key rotation event requires coordinated rollout of the new public key across the cluster before the old private key stops signing. This is operationally straightforward with Kubernetes Secrets but must be documented as an operational runbook.
- Enterprise scope claims are stored alongside the key hash in the database, not embedded in the key itself. This means scope changes (e.g., adding a new licensed endpoint namespace) take effect immediately on the next key resolution without requiring key rotation. This is convenient for account management but means the database is authoritative for scope at request time.
