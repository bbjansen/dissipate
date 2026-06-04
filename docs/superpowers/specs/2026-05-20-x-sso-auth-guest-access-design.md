# X SSO Authentication & Guest Access — Design Spec

**Sub-project:** 1a (Public Dashboard X SSO + Guest Access)
**Date:** 2026-05-20
**Status:** Draft

---

## Context

Dissipate is entering Phase 1 (Collector Phase) — acquiring retail users, hobbyists, and crypto-native individuals to download the browser extension and become data collectors. The public dashboard must showcase the platform's value without a login wall, then convert guests into authenticated users via X (Twitter) SSO. Authenticated users can personalize their experience, and eventually install the collector extension to earn tokens by contributing data.

This spec covers sub-project 1a only. Related sub-projects:

- **1b:** Extension personal dashboard (Tier 1 local UI + Tier 2/3 server-enriched)
- **1c:** Extension ↔ Dashboard bridge (identity linking, collector key auto-provisioning)

## Two User Personas (Phase 1)

| Persona            | Auth method     | Features                                                                                                  |
| ------------------ | --------------- | --------------------------------------------------------------------------------------------------------- |
| **Guest**          | None            | Full read-only access to public data, partial access to detail pages, locked previews of premium features |
| **Community user** | X OAuth 2.0 SSO | Full access to all features, personalization, workspaces, investigations, reports, alerts, profile        |

Institutional roles (analyst, guardian, staff, admin) are Phase 2 and are not part of this spec. The existing `auth` module and `dashboard_users` table remain untouched.

## Value Exchange

Guests pay nothing and see a powerful CIB detection dashboard with real data. To personalize (save workspaces, create investigations, generate reports, monitor alerts), they connect with X. They pay with their data (X profile, tweets, social graph) and in return get a free, full-featured platform. This is step one in the funnel toward downloading the collector extension and earning tokens.

---

## Auth Flow

### X OAuth 2.0 Authorization Code Flow with PKCE

```
Guest clicks "Connect with X"
        │
        ▼
Dashboard stores current page URL in sessionStorage
        │
        ▼
Dashboard redirects to: GET /v1/auth/x
        │
        ▼
API generates PKCE code_verifier + code_challenge
API generates random state token
API stores {state, code_verifier, redirect_uri} in Redis (5 min TTL)
API redirects to X authorize URL with params:
  - response_type=code
  - client_id
  - redirect_uri=/v1/auth/x/callback
  - scope=users.read tweet.read follows.read offline.access
  - state
  - code_challenge
  - code_challenge_method=S256
        │
        ▼
User approves on X consent screen
        │
        ▼
X redirects to: GET /v1/auth/x/callback?code=xxx&state=yyy
        │
        ▼
API validates state against Redis
API exchanges code + code_verifier for X tokens (server-side, confidential client)
API fetches X profile: GET https://api.twitter.com/2/users/me?user.fields=...
API upserts community_users record (find by x_user_id, create or update)
API encrypts X tokens and stores in community_users.x_tokens_encrypted
API issues Dissipate JWT pair via shared TokenService
API stores refresh token hash in Redis
API redirects to dashboard: /auth/x/callback?code=one_time_exchange_code
        │
        ▼
Dashboard callback page:
  - Exchanges one-time code for JWT pair via POST /v1/auth/x/token (server-side)
  - Stores JWT pair in localStorage
  - Migrates guest localStorage preferences to server via PATCH /v1/auth/x/preferences
  - Redirects to the page stored in sessionStorage (or home)
        │
        ▼
User is authenticated — all features unlocked
```

### Returning Users

On app load:

1. Check localStorage for existing JWT
2. If access token is valid (not expired) → hydrate auth store, fetch profile
3. If access token expired but refresh token exists → call POST /v1/auth/x/refresh
4. If refresh succeeds → new JWT pair, hydrate auth store
5. If refresh fails → clear tokens, user is a guest

### Logout

1. Call POST /v1/auth/x/logout (revokes JWT via Redis)
2. Clear localStorage tokens
3. Reset auth store to guest state
4. User remains on current page as guest

---

## Database Schema

### New table: `community_users`

```sql
CREATE TABLE community_users (
  id                    UUID PRIMARY KEY DEFAULT gen_random_uuid(),

  -- X identity
  x_user_id             TEXT NOT NULL UNIQUE,
  x_handle              TEXT NOT NULL,
  x_display_name        TEXT,
  x_avatar_url          TEXT,
  x_banner_url          TEXT,
  x_bio                 TEXT,
  x_location            TEXT,
  x_website_url         TEXT,
  x_verified            BOOLEAN,
  x_account_type        TEXT,
  x_pinned_tweet_id     TEXT,

  -- X metrics
  x_followers_count     INTEGER,
  x_following_count     INTEGER,
  x_tweet_count         INTEGER,
  x_listed_count        INTEGER,
  x_likes_count         INTEGER,

  -- X account metadata
  x_account_created_at  TIMESTAMPTZ,
  x_profile_synced_at   TIMESTAMPTZ,

  -- X tokens (encrypted at rest)
  x_tokens_encrypted    TEXT NOT NULL,

  -- Dissipate identity
  role                  TEXT NOT NULL DEFAULT 'community',
  collector_key_hash    TEXT,
  collector_tier        SMALLINT NOT NULL DEFAULT 0,
  token_balance         INTEGER NOT NULL DEFAULT 0,
  preferences           JSONB NOT NULL DEFAULT '{}',

  -- Timestamps
  created_at            TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at            TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX idx_community_users_x_user_id ON community_users (x_user_id);
CREATE INDEX idx_community_users_x_handle ON community_users (x_handle);
CREATE INDEX idx_community_users_collector_tier ON community_users (collector_tier);
```

### No changes to existing tables

The existing `dashboard_users` table, `collectors` table, and `auth` module remain untouched. They are reserved for Phase 2 institutional use.

---

## API Architecture

### New module: `x-auth`

Location: `apps/api/src/app/modules/x-auth/`

```
x-auth/
├── x-auth.module.ts
├── x-auth.controller.ts
├── x-auth.service.ts
├── x-auth.repository.ts
├── strategies/
│   └── x-oauth.strategy.ts
└── dto/
    ├── x-callback-query.dto.ts
    └── update-preferences.dto.ts
```

### Endpoints

| Method | Path                     | Auth      | Purpose                                                                                              |
| ------ | ------------------------ | --------- | ---------------------------------------------------------------------------------------------------- |
| GET    | `/v1/auth/x`             | Public    | Generate X OAuth URL, redirect browser                                                               |
| GET    | `/v1/auth/x/callback`    | Public    | Exchange X auth code for tokens, upsert user, generate one-time exchange code, redirect to dashboard |
| POST   | `/v1/auth/x/token`       | Public    | Exchange one-time code for Dissipate JWT pair (prevents tokens in URL/browser history)               |
| POST   | `/v1/auth/x/refresh`     | Public    | Refresh Dissipate JWT pair                                                                           |
| POST   | `/v1/auth/x/logout`      | Community | Revoke JWT via Redis                                                                                 |
| GET    | `/v1/auth/x/me`          | Community | Return community user profile                                                                        |
| PATCH  | `/v1/auth/x/preferences` | Community | Update user preferences                                                                              |

### Shared TokenService

Extract JWT issuance logic from the existing `AuthService.issueTokenPair()` into a shared service:

Location: `libs/common/services/token.service.ts`

Both `auth` (institutional) and `x-auth` (community) modules import and use this service. The existing `AuthService` delegates to it — no behavior change for institutional auth.

### JWT payload

```typescript
// Updated union type
type AnalystRole = 'analyst' | 'guardian' | 'staff' | 'public' | 'community';

// Community JWT access payload
interface CommunityJwtPayload {
  sub: string; // community_users.id
  role: 'community';
  trust_score_band: 'C'; // default for community, may evolve
  x_handle: string;
  collector_tier: number;
  jti: string;
  iat: number;
  exp: number;
}
```

This extends the existing `JwtAccessPayload` shape so the current `JwtAuthGuard` and `RolesGuard` work without modification.

### Guard behavior

| Decorator                       | Behavior                                                                                         |
| ------------------------------- | ------------------------------------------------------------------------------------------------ |
| `@Public()`                     | No change — fully open                                                                           |
| `@Roles('community')`           | Community users only                                                                             |
| `@Roles('analyst', 'guardian')` | Institutional only — community users rejected                                                    |
| `@CommunityAuth()`              | New shorthand for `@Roles('community', 'analyst', 'guardian', 'staff')` — any authenticated user |
| No decorator (default)          | Requires any valid JWT                                                                           |

Existing institutional endpoints are safe by default — they don't include `'community'` in their `@Roles()` decorators, so community users cannot access them.

### New decorator

```typescript
// libs/common/decorators/community-auth.decorator.ts
export const CommunityAuth = () => Roles('community', 'analyst', 'guardian', 'staff');
```

---

## Environment Variables

New variables required:

```env
# X OAuth 2.0
X_CLIENT_ID=            # From X Developer Portal
X_CLIENT_SECRET=        # From X Developer Portal
X_CALLBACK_URL=         # https://api.dissipate.io/v1/auth/x/callback (or localhost for dev)

# Token encryption
X_TOKEN_ENCRYPTION_KEY= # AES-256-GCM key for encrypting X tokens at rest
                        # Generate: openssl rand -hex 32

# Dashboard URL (for redirect after OAuth)
DASHBOARD_URL=          # https://dissipate.io (or http://localhost:4200 for dev)
```

---

## Dashboard Architecture

### Auth store (Zustand)

Location: `apps/dashboard/src/shared/stores/auth.store.ts`

```
State:
  user: CommunityUser | null
  isAuthenticated: boolean
  isLoading: boolean

Actions:
  connectWithX() → stores current URL in sessionStorage, redirects to /v1/auth/x
  handleCallback(accessToken, refreshToken) → stores tokens, fetches profile, migrates prefs
  logout() → calls API, clears tokens, resets state
  refreshProfile() → re-fetches /v1/auth/x/me
  migratePreferences() → sends localStorage prefs to PATCH /v1/auth/x/preferences
```

Replaces the existing `useAuth` hook. All components read from this store.

### AuthGate component

Location: `apps/dashboard/src/shared/components/AuthGate.tsx`

Reusable wrapper for protected features:

```tsx
<AuthGate
  feature="investigations"
  preview="Build custom cases and track evidence"
  stat="23 active investigations"
>
  <InvestigationList />
</AuthGate>
```

When guest: renders locked overlay with feature name, preview text, live stat, and "Connect with X" button.
When authenticated: renders children directly.

### Partial-access pattern for detail pages

Campaign detail, account detail, and entity detail use dockview workspaces. Each workspace config defines:

```typescript
{
  panels: [...],         // full panel list
  guestPanels: [...]     // subset visible to guests
}
```

The workspace loader checks `isAuthenticated`:

- **Guest:** loads `guestPanels` layout, remaining panels render as locked AuthGate overlays within the dockview grid
- **Authenticated:** loads full `panels` layout

### Callback page

New route: `/auth/x/callback`

Minimal page that:

1. Extracts one-time `code` from URL params
2. Calls `authStore.handleCallback(code)` which exchanges it for JWT pair via POST /v1/auth/x/token
3. Shows brief loading state
4. Redirects to stored return URL (sessionStorage) or home

### Nav gating

The sidebar reads `isAuthenticated` from the auth store:

**Guest nav (11 items):**

```
Overview
Campaigns
Accounts
Entities
Network
Alerts              🔒
Live Feed           🔒
Investigations      🔒
Reports             🔒
Workspace           🔒
Audit Log           🔒
```

**Authenticated nav (12 items):**

```
Overview
Campaigns
Accounts
Entities
Network
Alerts
Live Feed
Investigations
Reports
Workspace
Audit Log
Profile
```

- Locked items show a lock icon badge
- Clicking a locked item navigates to the page and shows the AuthGate overlay
- Profile only renders when authenticated
- Settings is removed from consumer nav entirely (admin-only, separate dashboard in Phase 2)

### Soft nudge system

A `NudgeProvider` context wraps the app:

| Trigger                            | Nudge                                                                        |
| ---------------------------------- | ---------------------------------------------------------------------------- |
| Guest hits a locked panel or page  | AuthGate overlay with contextual value prop                                  |
| 3+ page navigations                | Subtle top banner: "Enjoying Dissipate? Connect with X to save your session" |
| 30s+ dwell on network graph        | Tooltip: "This is 50 of N nodes. Connect to explore the full network"        |
| Clicks locked feature              | AuthGate modal with X connect + feature-specific value prop                  |
| Return visitor (localStorage flag) | Welcome-back banner: "Connect with X to pick up where you left off"          |
| Scrolls deep into campaign detail  | Inline CTA: "Want to track this campaign? Connect for alerts"                |

All nudges are dismissible. "Don't show again this session" flag in sessionStorage.

---

## Feature Gating Matrix

### Storefront (guest, no auth)

| Feature          | Access level                                                                                             |
| ---------------- | -------------------------------------------------------------------------------------------------------- |
| Home / TOC       | Full — all KPI cards, heatmaps, risk matrix, sparklines (except LLM FinOps panels: hidden)               |
| Campaigns list   | Full — browse, filter, sort                                                                              |
| Campaign detail  | Partial — summary, graph, timeline visible. Evidence (3 items then blur), notes, IOCs, bot scores locked |
| Accounts list    | Full — browse, filter, sort, scatter plot                                                                |
| Account detail   | Partial — score card, network mini visible. Remaining 17 panels locked with previews                     |
| Entities list    | Full — browse, filter, search                                                                            |
| Entity detail    | Partial — co-occurrence graph, mention chart visible. Rest locked                                        |
| Network graph    | Limited — renders max 50 nodes. Path finder locked. Time slider locked.                                  |
| Campaign compare | Full                                                                                                     |

### Velvet Rope (visible but locked)

| Feature        | What guests see                                                                                                       |
| -------------- | --------------------------------------------------------------------------------------------------------------------- |
| Alerts         | Locked page with live stat: "N active alerts — Connect with X to monitor threats in real-time"                        |
| Live Feed      | Locked page with animated preview: streaming cards blur in/out, "Connect with X for live enrichment feed"             |
| Investigations | Locked: "Build custom cases, track evidence, collaborate. Connect with X to start investigating"                      |
| Reports        | Locked: report template cards visible, "Generate" buttons disabled. "Connect with X to generate intelligence reports" |
| Workspace      | Locked: "Create custom dashboards tailored to your workflow. Connect with X to build your workspace"                  |
| Audit Log      | Locked: "N platform events logged — Connect with X to explore the full audit trail"                                   |

### Write features (auth required, no preview)

| Feature                 | Notes                        |
| ----------------------- | ---------------------------- |
| Create/save workspaces  | Server-side persistence      |
| Save layout profiles    | Dockview layouts per-user    |
| Create investigations   | Full CRUD                    |
| Leave notes/annotations | On campaigns, investigations |
| Generate reports        | Server-side compute          |
| Alert preferences       | Per-user notifications       |
| Account watchlists      | Track specific accounts      |
| Saved filters/defaults  | Preference persistence       |
| Export (CSV, STIX)      | Data extraction tracking     |
| Campaign bookmarks      | Persistence                  |
| Cmd+K saved views       | Persistence                  |
| Profile page            | Identity management          |

---

## Collector Extension Integration (1a scope)

Within the scope of this sub-project, the only extension-related work is:

1. **Collector registration endpoint:** `POST /v1/collectors/register` — authenticated community users can register as a collector. Returns an API key that the extension stores internally.
2. **`collector_tier` field on `community_users`** — updated when extension registers (0 → 1) or upgrades tier (1 → 2, 2 → 3).
3. **`collector_key_hash` field on `community_users`** — SHA-256 hash of the issued collector key.

The extension-side logic (detecting auth session, calling register, storing key, tier upgrade flows) is covered in sub-project 1c.

---

## Security Considerations

| Concern                                           | Mitigation                                                                                       |
| ------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| X client secret exposure                          | Server-side only. Never sent to browser. Confidential client flow.                               |
| CSRF on OAuth callback                            | State parameter validated against Redis. PKCE code_verifier prevents code interception.          |
| X token theft                                     | Encrypted at rest (AES-256-GCM). Decrypted only in-memory for API calls.                         |
| JWT theft from localStorage                       | Access token is short-lived (15 min). Refresh token rotation (single-use). Revocation via Redis. |
| Replay attacks                                    | JTI (JWT ID) tracked in Redis. Single-use refresh tokens.                                        |
| Community users accessing institutional endpoints | Default guard behavior rejects community role. Explicit `@Roles()` opt-in required.              |
| Rate limiting on auth endpoints                   | Throttler applied to `/v1/auth/x/*` endpoints (existing NestJS throttler module).                |
| OAuth state expiry                                | Redis TTL of 5 minutes on state + code_verifier.                                                 |

---

## Out of Scope

- Institutional auth (email/password for analyst/guardian/admin) — Phase 2
- Enterprise API keys — Phase 2
- Admin/operator settings dashboard — Phase 2
- Extension personal dashboard — Sub-project 1b
- Extension ↔ dashboard identity bridge — Sub-project 1c
- Token earning/gamification mechanics — separate spec
- Background tweet processing pipeline — separate spec
- X webhook/streaming integration — separate spec
