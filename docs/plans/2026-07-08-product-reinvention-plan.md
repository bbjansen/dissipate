# Dissipate — 3-Month Product Reinvention Plan

_Created 2026-07-08. Grounds a PoC/MVP → focused product transition. Based on
four parallel audits (auth/funnel, data provenance, platform-agnostic
readiness, funnel/preset UX walkthrough), a docs review, and the micro-LLM
research report._

## North Star (the one angle)

**Dissipate is an extension-first, platform-agnostic, privacy-first product.**

1. A user visits **dissipate.com**, installs + enables the **browser extension**.
2. Only with the extension enabled do they get **full dashboard access**.
3. The dashboard is primarily **their personal view**, driven by **local
   extension data** (respects local-only tiers 0/1 — nothing leaves the
   browser unless they opt in).
4. The **remote server** is used for (a) optional extra processing they opt
   into, and (b) the **background global/aggregate** dashboards (cross-account,
   cross-platform state) — a distinct, clearly-labeled surface.
5. **Linking a platform account (X today, any platform later) is optional** —
   it only _extends_ specific features (Radar, Shield personal firewall).
6. **Platform-agnostic**: started with X; the core already supports 10
   platforms by enum. Add real platforms (Reddit next).
7. **Self-hosted micro-LLMs** (Ollama/Llama) replace the Claude plan for
   scale; Claude becomes an optional premium fallback.

The extension is the product. Getting it onto many laptops is the goal;
monetization comes later.

## The single most important realization

**Most of this is already designed and partially built — it drifted, it
didn't get invented wrong.**

- The **vision is documented**: `docs/research/010-local-first-architecture`,
  `014-platform-adapter-design`, `009-cross-platform-data-schema`,
  `013-browser-extension-architecture`; decisions `009-hybrid-llm`,
  `032-extension-mv3-architecture`.
- The **core is already right**: the `platform_type` enum, the
  observation/account/edge/campaign schema, **every** enrichment/detection
  worker, and the 52-field enrichment schema are already platform-neutral.
  The extension has a real adapter architecture (`platform.contract.ts`,
  hostname registry) and local SQLite storage.
- **100% of the X coupling is at the ingestion/identity edge**, and the
  biggest product gaps are **broken seams**, not missing architecture.

So this is **realignment + finishing**, not a rewrite. That de-risks it.

**Strongest evidence:** the auth audit found the product is coded **JWT-first
(X-OAuth-first)** — the _inverse_ of the vision — but the authoritative ADRs
describe the vision exactly. **ADR-010** (local-first: "Tier 1 = no account,
the extension is a standalone product") and **ADR-018** (collector-key =
identity, JWT = for analysts) never mention X OAuth. X login was a later
bolt-on (`docs/superpowers/plans/2026-05-20-x-sso-auth-guest-access.md`) that
turned X into the master identity — even the extension's collector key can
only be minted behind an X login. **The reinvention is a return to
ADR-010/018**, demoting X from "identity" to "optional link."

---

## Audit findings that drive the plan

### A. The local-data channel is broken end-to-end (highest-impact bug)

The dashboard's `useShieldRpc` posts `type:'RPC'` via the content-script
bridge, but the extension's message router has **no `'RPC'` handler**, and the
response shape is mismatched (`value` vs `data`). **Every Shield panel — the
surface designed to be local — currently gets `"no handler for RPC"` and falls
back to empty/TierGate.** The local data exists (SQLite `observations`/
`accounts`, shield score cache, filter-audit table); it's just unreachable.

### B. Data provenance (what should move local)

- **Should be local, isn't** (data exists in the extension): **Shield**
  (broken bridge), **Radar** (remote/stubbed), **Accounts** (remote),
  **Audit Log** (remote, but a local audit store exists), **Alerts** (no
  local source yet).
- **Legitimately remote — leave alone**: Campaigns, Entities, Investigations,
  Reports, LLM FinOps, Settings/Workspace persistence, `/stats/*` aggregates.
- **Ambiguous — needs a per-widget decision**: home KPI widgets, Network
  graph, Live Feed/Activity (named "personal" but implemented as server
  aggregates).

### C. Funnel is not actually gated on the extension

The full dashboard (home, network, accounts…) is reachable with **no
extension installed**. Only individual panels gate. There's no top-level
"extension enabled → access" gate the vision calls for. Shield/Radar correctly
show an install landing.

### D. Auth confusion — and the deeper blocker: no extension identity

Three auth systems: staff `dashboard_users` (email/pw), community
`community_users` (X OAuth — the only social login), extension `collectors`
(platform-neutral API key). Plus a guest mode and the `AuthGate`
`extension|x-account` split, with five different CTA stories across surfaces.

But the **real blocker is below the UI**: the product is coded **JWT-first**.
A global `JwtAuthGuard` protects the whole API, and the **only** way to mint
any user identity — **including the extension's own `dsp_col_` collector key**
— is to log in with X (`POST /v1/auth/x/collectors/register` requires
`@Roles('community')`). **There is no extension-only enrollment path.** The
extension's collector-key data path is **wired but dead**:
`collectorHashStore` is never written, `GET_CONFIG` omits it, tier defaults to
1 — so every upload fails "Collector hash not configured." So the local
pipeline is broken at **two** layers: identity (no key) and transport (no RPC
handler). The personal API controllers (investigations, reports, radar,
shield, audit, notifications, stats/personal) all key off `req.user.sub` and
accept **only** a JWT — no collector-key principal. Making the dashboard
extension-first is therefore a **backend prerequisite**, not just a frontend
gating change.

Also: **no `middleware.ts` / zero route-level gating** — `/accounts`,
`/campaigns`, `/entities`, `/network`, `/settings`, and `[id]` detail routes
render fully open to anonymous users (dead `guestPanels = []` short-circuits).
Config bug: the extension `manifest.json` targets `dissipate.io` /
`api.dissipate.io`, but the product is **dissipate.com** — detection silently
fails on the real domain.

### E. Platform-agnostic = an edge-adapter problem

Neutral: schema, pipeline, ML workers, enrichment schema, REST ingest,
collector-auth, ~90% of analysis-page UI. X-hardcoded edge: X OAuth,
`community_users` (the one deeply X-shaped table, no `platform` column),
tweet-sync, radar graph-fetcher, data-collector, extension network
interceptor + Shield DOM. Latent bugs: `platform:'x'` vs `'x_twitter'` in
`tweet-transformer.ts`; enum drift (`threads` vs `other`) between domain and
persistence; `selector_configs.platform` is loose `text`.

### F. Dashboard presets need a real polish pass

Even default presets show dead space (empty "Recent Alerts" dominating the
home grid, oversized heatmap with tiny content, unbalanced Network legend).
A systematic preset-by-preset review is warranted.

### G. LLM: constrained decoding solves quality; micro-models are viable

Prior research + eval: **constrained decoding (Ollama `format`=schema) hit
100% JSON-valid + 100% schema-match on a 1.7B model.** Recommended stack:
Qwen3-1.7B (triage) + Qwen3-4B (full), Apache-2.0, vLLM with `guided_json` on
one small GPU (L4/A10G); Ollama as fallback (llm-router already integrates
it). The malformed-JSON failure is a decoding-constraint problem, not a
model-size problem. Value-accuracy vs a ground-truth model is the next eval.

---

## Phased plan (~13 weeks)

Phases overlap where dependencies allow. Each **workstream** is a domain that
can be fanned out to focused agents with its own task list.

### Phase 0 — Decisions & quick correctness (Week 1)

- [ ] **Ratify the North Star** as a product ADR (this doc → `docs/decisions`).
- [ ] **License decision** (AGPL-3.0 vs BSL) — blocks anything public.
- [ ] **Fix latent bugs** (small, high-value): `platform:'x'`→`'x_twitter'`;
      reconcile domain/persistence platform enum; `selector_configs.platform`
      → enum type; **fix the `dissipate.io`→`dissipate.com` domain mismatch in
      the extension manifest + bridge** (detection fails on the real domain).
- [ ] **Deploy groundwork** (parallel): metered LLM key path, VPS + Cloudflare
      Tunnel/Access decision.

### Phase 1 — Make the local-data product real (Weeks 2–4)

_Workstream: Extension-first foundation. The core of the reinvention. The
identity backend comes FIRST — the extension can't be an identity today, so
the RPC bridge and local surfaces are blocked until enrollment exists._

**1. Backend identity (the true #1 blocker — nothing else works without it):**

- [ ] **B1 — extension enrollment endpoint.** A `@Public` route that mints a
      `collectors` row + `dsp_col_` key from an extension attestation/device
      fingerprint **without an X JWT** (ADR-010 Tier-2 "free key at account
      creation"). `Collector.extension_version` + `ApiKeyGuard` fingerprinting
      already anticipate this.
- [ ] **B2 — unified principal.** A guard that populates identity from **JWT
      OR collector key**, scoping personal data by `collector_id`. Make the
      personal controllers (investigations, reports, radar, shield, audit,
      notifications, stats/personal, layout-profile writes) accept it.
- [ ] **B3 — unify the two `ApiKeyGuard`s** (`request.collector` vs
      `request.collectorPayload`) so Roles/Tier guards see one principal
      shape; **B4 — derive tier from `collectors.trust_score`**, not the JWT
      band.

**2. Wire the extension identity + data path (unblocks uploads AND local reads):**

- [ ] **F1 — store the collector key**: on B1 enrollment, write
      `collectorHashStore`, include it in `GET_CONFIG`; uploads to
      `/v1/observations/batch` + `/v1/shield/scores/bulk` start working.
- [ ] **Fix the extension RPC bridge** — add a `type:'RPC'` dispatcher that
      maps `method`→local read; fix `value`/`data`; implement `getStats`,
      `getObservations`, `getAccounts`, `getSettings`/`updateSettings`,
      `getAuditStats` (exists), and compute `getNarratives`/
      `getSourceBreakdown`/`getCoActionAlerts` from SQLite. **Resurrects
      Shield.** Also handle `dissipate:request-data` (personal-threat-card).
- [ ] Collapse the **two conflicting Shield score-fetch paths** (Bearer JWT vs
      collector key) onto the collector-key path so Shield works extension-only.

**3. Gate + streamline (now that extension = identity):**

- [ ] **Top-level extension gate + landing/onboarding** — add `middleware.ts`/
      route gating; dashboard access requires the extension; real landing page;
      delete the ~10 dead `guestPanels = []` short-circuits that leave list
      pages fully open.
- [ ] **Collapse AuthGate to one model** — drop `x-account` mode (B2 makes it
      unnecessary); every gate is `requires:'extension'`; X connect becomes an
      in-feature _optional_ upsell that only lights up Radar + Shield-personal.
      Fix `/radar` (add extension path) and `/shield` (accept unified identity).
      One tier source (collector, not the `??`-merge). Unify CTA copy.
- [ ] **Move Radar / Accounts / Audit / Alerts to local readers** (tier 0/1
      local; server = opt-in enrichment for tier 2+); resolve the ambiguous
      widgets (home KPIs, network, live feed) as local vs global explicitly.

### Phase 2 — Platform-agnostic (Weeks 5–8)

_Workstream: multi-platform edge. Reddit as the second platform._

- [ ] **Generalize identity**: `community_users` → `connected_accounts`
      keyed `(platform, platform_user_id)` with JSONB profile; migrate X rows
      to `platform='x_twitter'`; drop `x_handle` from the JWT.
- [ ] **`SocialAuthProvider` abstraction** + `/v1/auth/:platform`; `XProvider`
      first; extract the triplicated token-refresh into one client. (Design
      for non-OAuth2 flows: Bluesky/Telegram/Mastodon.)
- [ ] **`PlatformFetcher`/transformer** interface; add **Reddit** fetcher +
      transformer + data-collector strategy.
- [ ] **Extension multi-platform**: add `matchApiUrl()`/`parseApiResponse()`
      seam to `PlatformAdapter`; refactor `x-interceptor` off the registry;
      Reddit adapter; Shield reads `SelectorConfig`; extend manifest.
- [ ] **UI**: `connectWith(platform)`; consolidate the duplicated platform
      label/color maps; de-X copy; consider an i18n layer.

### Phase 3 — LLM migration & data richness (Weeks 6–10, overlaps 1–2)

_Workstream: self-hosted enrichment._

- [ ] **Value-accuracy eval** vs Claude ground truth (harness exists).
- [ ] **Constrained decoding** wired through the router into the cognitive
      worker (`response_format: json_schema`) → 100% JSON validity regardless
      of model.
- [ ] **Stand up Ollama/vLLM** (Qwen3-1.7B triage + Qwen3-4B full) on the
      VPS/small GPU; router already has the Ollama provider. Contain resource
      use (constrained micro-models, batching, tiered routing); Claude =
      optional premium fallback.

### Phase 4 — Dashboard polish (Weeks 9–12)

_Workstream: UX._

- [ ] **Systematic preset-by-preset rebuild** — every page's presets: fix dead
      space, widget sizing/proportions, overlapping/tiny grids, too-many-
      widgets, ugly defaults, empty/loading states.
- [ ] Funnel/onboarding UX polish; responsive sizing.

### Phase 5 — Hardening & launch (Weeks 12–13)

- [ ] Deploy to VPS behind Cloudflare Tunnel/Access; secrets rotation.
- [ ] **Ship the extension to the Chrome Web Store** (the distribution engine).
- [ ] Legal/compliance pass (platform ToS, GDPR/EU residency).
- [ ] Realign docs to the shipped model.

---

## Sequencing & dependencies

- **Phase 1 is the spine** — the extension RPC bridge unblocks the entire
  local-data product; do it first.
- **Phase 3 (LLM)** can run in parallel from Week 6 (independent of the
  frontend/identity work).
- **Phase 2 (platform-agnostic)** depends on Phase 1's clean auth model
  (identity generalization builds on the streamlined model).
- **Phase 4 (polish)** trails the functional work so it polishes real surfaces.
- **Phase 0 license + Phase 5 legal** gate anything public.

## How we execute (process)

- One task list per workstream; every task tracked, marked done only when
  fully implemented (no stubs/TODOs/placeholders).
- Fan out focused agents per domain; adversarially verify findings; verify
  against the running stack with observable data, not assumptions.
- No corner-cutting: each phase ends green (tests + typecheck + lint) and
  verified in-browser/in-container.
