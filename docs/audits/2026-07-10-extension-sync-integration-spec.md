# Extension → Backend Observation Sync: Root Cause, Target Architecture, and Implementation Plan

## 1. Root cause

Observations never reach the backend because of **four compounding breaks**, three of which are total blockers. Even fixing any one leaves the pipeline dead — they must all be fixed. Ranked by position in the flow (earliest break dominates):

### Rank 1 (BLOCKER) — `OBSERVATION_BATCH` has no service-worker handler; the entire collected stream is dropped at the SW before storage or upload

The MAIN-world interceptor fires correctly, parses X.com GraphQL responses, dedupes, and `postMessage`s to the isolated bridge, which forwards to the SW:

- Producer: `extension/src/entry/content-scripts/x-feed.ts:63` sends `chrome.runtime.sendMessage({ type: 'OBSERVATION_BATCH', payload: batch }, …)`.
- Consumer: `extension/src/modules/observations/handlers.ts:47-92` — `createObservationHandlers` registers **only** `COLLECT_OBSERVATION` (line 53) and `GET_OBSERVATION_STATS` (line 85). There is no `OBSERVATION_BATCH` key.
- Router: `extension/src/messaging/router.ts:66-71` — `merged[msg.type]` is undefined, so it returns `{ ok:false, error:{ code:'UNKNOWN_MESSAGE', message:'no handler for OBSERVATION_BATCH' } }`.
- Policy `message-policy.ts:35` allows the type and a Zod schema `validation/messages.ts` exists for it — proof the handler was intended but never authored (missed in the modules/ refactor, commit `2c9ea86`). `git log -S'OBSERVATION_BATCH:'` on handlers.ts returns nothing.

Confirmed identical in the shipped `dist` bundle. Result: **zero SQLite rows are ever written for feed observations**, and the popup "N collected" counter is illusory (incremented client-side in `x-feed.ts:56` before the SW confirms).

**Silent-failure amplifier (MAJOR):** `x-feed.ts:63-69` — the `sendMessage` callback only inspects `chrome.runtime.lastError` (a transport error). `UNKNOWN_MESSAGE` is returned via a successful `sendResponse` (router.ts:83), so `lastError` is unset and the else branch fires `updateStatus('ok', '${obsTotal} collected')`. The UI reports success while every batch is dropped.

### Rank 2 (BLOCKER) — the observations → sync upload bridge is fully disconnected

Even if `OBSERVATION_BATCH` were handled and stored:

- `enqueueUpload()` (`extension/src/modules/observations/upload.ts:24`) is the only bridge from observations to the sync module and has **zero callers** (only its definition + re-export in `observations/index.ts`). Nothing ever enqueues an upload.
- **Payload field mismatch:** `upload.ts:27-30` sends `payload: { observations: StoredObservation[] }`, but the sync handler `extension/src/modules/sync/handlers.ts:25-26` reads `payload.batch` (`const batch = Array.isArray(payload?.batch) ? payload.batch : []`). Field names differ (`observations` vs `batch`) — even if wired, every enqueued batch would be empty `[]`.

### Rank 3 (BLOCKER) — wire schema mismatch; the DTO rejects the extension payload with HTTP 400 (proven at runtime)

`uploadJob` serializes `job.batch` verbatim (`api-client.ts:88-92`). `StoredObservation` (`extension/src/shared/types/observation.types.ts:41-76`) uses `_hash`-suffixed keys; the DTO (`observation-item.dto.ts`) expects un-suffixed keys. **Live replay of the exact extension payload → HTTP 400:**

```
["observations.0.property post_id_hash should not exist",
 "…author_id_hash should not exist","…urls_hashed should not exist",
 "…reply_to_id_hash should not exist","…repost_of_id_hash should not exist",
 "…platform_post_id must be a string","…platform_author_id must be a string",
 "…dp_epsilon must be a number","…reply_to_id must be a string","…repost_of_id must be a string"]
```

Field map required: `post_id_hash→platform_post_id`, `author_id_hash→platform_author_id`, `reply_to_id_hash→reply_to_id`, `repost_of_id_hash→repost_of_id`, `text_hash→text_hash` (ok), `urls_hashed→urls`. `dp_epsilon` is **required** (`observation-item.dto.ts:45-49`, no `@IsOptional`) but absent from `StoredObservation` entirely. A hand-corrected payload (`platform_post_id`, `platform_author_id`, `dp_epsilon:1.0`, `reply_to_id:null`, `repost_of_id:null`) → **HTTP 202**, row written to `observations` with `first_collector_id` matching the enrolled collector (proven). Auth, routing, and persistence are all healthy — only the schema is wrong. Extra keys with no DTO home: `media_urls`, `location`, `bot_score`, `session_id`, `text_excerpt`.

**Secondary DTO bug (MAJOR):** `observation-item.dto.ts:106,112` — `@ValidateIf((o) => o.reply_to_id !== null)`. For a normal top-level post the field is `undefined`; `undefined !== null` is `true`, so the string+HEX64 validators run and fail. Only an explicit `null` (or valid 64-hex) passes. Confirmed live: omitting the fields → 400; sending `null` → 202.

### Rank 4 (MAJOR, by design but fatal for new users) — tier-1 self-gating blocks all uploads with no promotion path

- `api-client.ts:74-76` returns `{ ok:false, error:'Tier N — uploads require tier 2+' }` when `config.tier < 2`.
- A fresh collector enrolls as tier 1 (`collector-enrollment.service.ts:66` returns `tier:1`; extension `getTier()` defaults to 1; `getConfig()` at `api-client.ts:48` coerces anything but 2/3 to 1).
- No client code promotes a collector past 1. `setTier` is only called from the enrollment response, which always returns 1.

Net: a clean install can enroll but is architecturally incapable of uploading — and because Rank 1 also breaks the local-only store path, tier-1 users get **no data flow at all** (no upload AND no local storage).

**No retry loop (MAJOR):** the only alarm `KEEPALIVE_ALARM` (~25s, `service-worker.ts:47`) calls `ensureCollectorEnrollment()`, never `FORCE_FLUSH`/`drainUploadQueue`. `FORCE_FLUSH` has no callers, so queued jobs never retry.

**Backend is correct and unreachable.** Auth (`@Public()` bypass at `unified-auth.guard.ts:35` + controller-scoped `ApiKeyGuard`), key resolution (peppered HMAC lookup, `api-key.resolver.ts:51`), DTO validation, budget/dedup gates, and the 5-writer transaction (`transactional-ingest.writer.ts:48-93`) all work. The ingest path requires only a valid `X-API-Key` and a well-formed body — no JWT, no request signature.

---

## 2. Current-state map

| Stage                                          | File:line                                                                         | Status               | Blocking issue                                                  |
| ---------------------------------------------- | --------------------------------------------------------------------------------- | -------------------- | --------------------------------------------------------------- |
| MAIN-world interceptor injection               | `extension/src/entry/service-worker.ts:89-119`                                    | works                | —                                                               |
| fetch/XHR wrap + URL match (X GraphQL)         | `extension/src/entry/content-scripts/x-interceptor.ts:66-178`                     | works                | —                                                               |
| parse + dedupe + postMessage to isolated world | `x-interceptor.ts:41-56`                                                          | works                | —                                                               |
| isolated bridge → SW `sendMessage`             | `x-feed.ts:63`                                                                    | works                | Emits `OBSERVATION_BATCH` (no handler)                          |
| SW router policy admits message                | `router.ts:53-65` + `message-policy.ts:35`                                        | works                | —                                                               |
| **SW dispatch of batch**                       | `handlers.ts:47-92`                                                               | **broken (blocker)** | No `OBSERVATION_BATCH` handler → `UNKNOWN_MESSAGE`              |
| pseudonymize + SQLite store                    | `observation.repo.ts:15-37`, `handlers.ts:53`                                     | never reached        | Only `COLLECT_OBSERVATION` path stores; it has **no senders**   |
| observations→sync enqueue bridge               | `upload.ts:24`                                                                    | **broken (blocker)** | Zero callers; payload key `observations` vs handler's `batch`   |
| sync `ENQUEUE_UPLOAD` handler                  | `sync/handlers.ts:24-40`                                                          | works                | Reads empty `[]` due to field mismatch                          |
| periodic queue drain / retry                   | `service-worker.ts:47`                                                            | **broken (major)**   | No alarm calls `FORCE_FLUSH`/`drainUploadQueue`                 |
| REST upload client                             | `api-client.ts:65-119`                                                            | broken               | Tier<2 self-block + verbatim `_hash` schema                     |
| tier gate on upload                            | `api-client.ts:74`                                                                | broken (major)       | Fresh collector stuck tier 1, no promotion                      |
| **wire schema vs DTO**                         | `observation.types.ts:41-76` vs `observation-item.dto.ts`                         | **broken (blocker)** | `_hash` keys rejected; `dp_epsilon` missing → HTTP 400 (proven) |
| ingest auth (`@Public` + `ApiKeyGuard`)        | `observation.controller.ts:16-20`, `api-key.guard.ts:22`                          | works                | —                                                               |
| key resolution (peppered hash)                 | `api-key.resolver.ts:51-83`                                                       | works                | —                                                               |
| DTO `@ValidateIf` on reply/repost              | `observation-item.dto.ts:106-116`                                                 | broken (major)       | `undefined` fails; needs explicit `null`                        |
| domain validation / budget / dedup             | `observation.validator.ts`, `observation-input.checker.ts:52-70`                  | works                | —                                                               |
| DB transaction + outbox + queue publish        | `transactional-ingest.writer.ts:48-93`, `observation-publish.dispatcher.ts:34-70` | works                | —                                                               |

---

## 3. Target architecture

### Three credentials, one authenticated upload path

| Credential                    | Origin                                                                                         | Purpose                                                                                                    | Leaves browser?                 | Authenticates uploads?                            |
| ----------------------------- | ---------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- | ------------------------------- | ------------------------------------------------- |
| **HMAC installation key**     | `extension/src/shared/crypto/hmac.ts` — per-install, non-extractable, IDB                      | Local pseudonymization of handles/post-ids into 64-hex **before** data leaves the browser (Tier-1 privacy) | **No**                          | **No**                                            |
| **Collector key `dsp_col_…`** | Minted at enroll (`collector-enrollment.service.ts:51`), stored client-side as `collectorHash` | Durable collector identity / root secret                                                                   | Yes, as `X-API-Key` header      | **YES — this is the upload credential**           |
| **Collector JWT (RS256)**     | `POST /v1/collectors/token` exchanges the key (`collector-token.service.ts:36-64`)             | Short-lived rotating token for dashboard/page calls to `@Roles`/`@RequiredTier` routes                     | Yes, as `Authorization: Bearer` | No (used for score-fetch / dashboard, not ingest) |

**Decision: observation uploads authenticate with the collector `dsp_col_` key sent as `X-API-Key` to `POST /v1/observations/batch`.** No JWT, no HMAC request signing. This is the only path that works today: the controller is `@Public()` (bypasses the global `UnifiedAuthGuard`) and enforces its own `ApiKeyGuard` (`observation.controller.ts:16-20`). The collector-key branch inside `UnifiedAuthGuard` is irrelevant to ingest and only matters for `@CollectorOrCommunity` routes like stats.

### Tier model (decisive)

- **Tier 1** = local-only per ADR-010: pseudonymize + store in SQLite, **do not upload**. This is a legitimate state, not a bug — but the local-store path must actually run (it currently doesn't, Rank 1).
- **Tier 2+** = upload to backend via `X-API-Key`.
- The client-side `tier < 2` guard in `api-client.ts:74` is **correct as a gate** but wrong as a silent dead-end. The missing piece is a **promotion path**: the backend enrollment should return the collector's real trust tier, and the extension should refresh it. Recommendation in §6.

### Score fetch / dashboard

- The extension score path is inconsistent: `api-client.ts:141` targets a **phantom** `POST /v1/shield/scores/bulk` (grep across `apps/api/src` = zero matches → 404 every call), while `score-sync.ts` targets the real `GET /v1/shield/account-scores`. The real route is `@RequiredTier('hunter')` and the collector JWT carries no `role`/`trust_score_band`, so it 403s (`jwt.strategy.ts:25-27`, `shield.controller.ts:47-48`). Score fetch is out of scope for making **upload sync** work, but is documented in §6 as a follow-up.

---

## 4. Integration spec

### Ingest endpoint

- **URL:** `POST {apiBaseUrl}/v1/observations/batch` (literal `v1` in `@Controller('v1/observations')`; URI versioning is version-neutral, `main.ts:64`). Returns **HTTP 202**.
- **Auth header:** `X-API-Key: <dsp_col_ collector key>` (the client's `collectorHash`). `Content-Type: application/json`. No signature, nonce, or JWT.
- **Tier3 signal** (separate, out of scope here): `POST /v1/observations/tier3-signal`.

### Request DTO (`BatchObservationDto`)

```jsonc
{
  "observations": [
    /* 1..100 ObservationItemDto */
  ],
  "extension_version": "0.1.0", // required, 1..32 chars
  "tier": 2, // optional, 1..3
  "batch_id": "<uuidv4>", // optional
}
```

### `ObservationItemDto` — required vs optional (authoritative, from source)

**Required:** `platform` (enum), `platform_post_id` (64-hex), `platform_author_id` (64-hex), `observed_at` (ISO8601, within `[now-30d, now+5min]`), `obs_type` (enum), `dp_epsilon` (number `[0.1,10.0]`).

**Effectively required until DTO fix:** `reply_to_id`, `repost_of_id` — must be explicit `null` or 64-hex (the `@ValidateIf` bug at lines 106/112).

**Optional:** `language`, `text_excerpt`, `text_hash` (64-hex), `text_length`, `cc_who`/`cc_whom` (64-hex), `cc_citing`, `cc_sentiment`, `cascade_depth`, `cascade_root_id` (64-hex), `likes/reposts/replies/quotes/views/bookmarks`, `media_count`, `has_url`, `has_media`, `hashtags[]`, `urls[]`, `stego_flag`, `stego_score`, `account_creation_date`, `followers`, `following`, `posting_regularity`, `source_app`, `conversation_id`, `possibly_sensitive`, `media_keys[]`, `platform_data` (object).

**No DTO home (whitelist rejects → 400):** `media_urls`, `location`, `bot_score`, `session_id`. Must be dropped client-side or added to the DTO (§6 decision).

### Signing

None. Auth is bearer-style `X-API-Key`. Note: a leaked collector key lets anyone POST arbitrary observations (no body-bound signature) — a known minor risk (`api-key.guard.ts:22`), and a revoked key keeps passing for up to 60s (`api-key.resolver.ts:10`, `API_KEY_CACHE_TTL_MS=60_000`).

### Tier gating

- Client: upload only when `tier >= 2` (`api-client.ts:74`). Tier 1 = store locally only.
- Server: no tier gate on ingest itself; `tier1` never reaches the server, and the controller coerces an invalid tier to 3 (`controller.ts:40`).

### Error / retry semantics

- **202** — accepted; per-item `accepted`/`duplicate`/`rejected` with `rejection_code`.
- **400** — malformed body / whitelist violation / per-item validation. Currently the extension treats non-401/403 as transient and **re-queues forever** (`api-client.ts:114-118`) — a 400 (permanent) is retried indefinitely and is invisible in server logs (`GlobalExceptionFilter` doesn't log 400s). Retry policy must special-case 4xx-other as permanent (drop + surface).
- **401** — missing/oversized/unresolvable/inactive key. No retry.
- **429** — rate limit (`CollectorRateLimiter`) or epsilon budget exhausted (`EpsilonBudgetExhaustedException` + `Retry-After`). Retry after the header.
- **5xx / network** — transient; retry via queue drain.

---

## 5. Implementation plan (ordered, phased)

All work must start on a feature branch (`git checkout -b fix/extension-observation-sync` — currently on `main`, protected).

### Phase 0 — Reproduce & instrument (do first)

- [ ] **[verify]** Enroll a collector and confirm the DB row:
  ```bash
  curl -sS -XPOST localhost:3000/v1/collectors/enroll -H 'content-type: application/json' \
    -d '{"extension_version":"0.1.0","fingerprint":"dbg"}'
  # expect 201 {collector_key: dsp_col_…, collector_id, tier:1}
  ```
- [ ] **[verify]** Baseline count: `psql -c "select count(*) from observations;"` — record starting value.

### Phase 1 — Fix API DTO so a correct payload passes (BLOCKER + MAJOR)

- [ ] **[major]** `apps/api/src/app/modules/observation/dto/request/observation-item.dto.ts:106` — change `@ValidateIf((o) => o.reply_to_id !== null)` to `@ValidateIf((o) => o.reply_to_id !== null && o.reply_to_id !== undefined)` (and add `@IsOptional()`). Same at line 112 for `repost_of_id`. This lets normal posts omit these fields.
- [ ] **[decision-gated]** For `media_urls`/`location`/`bot_score`/`session_id`: either add optional fields to the DTO **or** confirm they are dropped client-side (Phase 2). See §6.
- [ ] **[verify]** Replay a corrected single-item batch with omitted `reply_to_id`/`repost_of_id`:
  ```bash
  curl -sS -o /dev/null -w '%{http_code}\n' -XPOST localhost:3000/v1/observations/batch \
    -H "X-API-Key: dsp_col_…" -H 'content-type: application/json' \
    -d '{"extension_version":"0.1.0","tier":2,"observations":[{"platform":"x","platform_post_id":"'"$(python3 -c 'print("a"*64)')"'","platform_author_id":"'"$(python3 -c 'print("b"*64)')"'","observed_at":"2026-07-10T12:00:00Z","obs_type":"post","dp_epsilon":1.0}]}'
  # expect 202
  ```

### Phase 2 — Align extension wire schema to the DTO (BLOCKER, no adapter layer per user rule)

Per the user's no-adapter-layer rule, align the producer types directly — do **not** write a mapper.

- [ ] **[blocker]** `extension/src/shared/types/observation.types.ts:41-76` — rename `StoredObservation` fields to the DTO contract: `post_id_hash→platform_post_id`, `author_id_hash→platform_author_id`, `reply_to_id_hash→reply_to_id`, `repost_of_id_hash→repost_of_id`, `urls_hashed→urls`. Add `dp_epsilon: number`. Decide `media_urls`/`location`/`bot_score`/`session_id` per §6.
- [ ] **[blocker]** Update `pseudonymize` (`extension/src/modules/observations/hasher.ts`) to emit the renamed fields, set `reply_to_id`/`repost_of_id` to `null` (not undefined) when absent, and populate `dp_epsilon` from the DP-noise source (`dp-noise.ts`).
- [ ] **[blocker]** Update the SQLite schema/`ObservationRepo.upsert` INSERT columns (`observation.repo.ts:15-37`) to the renamed columns.
- [ ] **[verify]** Use LSP `findReferences` on each renamed field before renaming to catch all call sites (repo INSERT, popup stats, RPC reads). After edits, run extension typecheck/build; fix all diagnostics.

### Phase 3 — Wire the `OBSERVATION_BATCH` handler (BLOCKER)

- [ ] **[blocker]** `extension/src/modules/observations/handlers.ts:47` — add an `OBSERVATION_BATCH` handler that validates the array via the existing `ObservationBatchMessage` Zod schema (`validation/messages.ts`), then for each item runs the same `pseudonymize → upsertAccount → incrementObsCount → upsertObservation` flow that `COLLECT_OBSERVATION` (lines 53-77) already implements. After storing, collect the `StoredObservation[]` and call `enqueueUpload(storedBatch)` (from `./upload`). Return `{ stored: n }`.
- [ ] **[verify]** Load the unpacked extension, browse x.com, confirm SW console shows stored rows and no `UNKNOWN_MESSAGE`. `GET_OBSERVATION_STATS` should return non-zero.

### Phase 4 — Fix the observations→sync bridge payload (BLOCKER)

- [ ] **[blocker]** `extension/src/modules/observations/upload.ts:13-30` — change the envelope from `payload: { observations }` to `payload: { batch }` to match the handler at `sync/handlers.ts:26`, which reads `payload.batch`. Keep the field name `batch` end-to-end.
- [ ] **[verify]** Confirm `ENQUEUE_UPLOAD` receives a non-empty `batch` (SW log at `sync/handlers.ts`).

### Phase 5 — Fix upload UI truthfulness & retry semantics (MAJOR)

- [ ] **[major]** `extension/src/entry/content-scripts/x-feed.ts:63-69` — inspect the router's application-level response, not just `lastError`. On `res.ok === false` call `updateStatus('error', res.error?.code ?? 'SW error')`. This surfaces future contract mismatches immediately.
- [ ] **[major]** `extension/src/modules/sync/api-client.ts:114-118` — treat non-401/403 **4xx** as permanent: log and return `{ ok:false, permanent:true }` so the queue drops rather than retries forever. Only 5xx/network/429 retry (429 honoring `Retry-After`).

### Phase 6 — Periodic queue drain (MAJOR)

- [ ] **[major]** `extension/src/entry/service-worker.ts:47` (`KEEPALIVE_ALARM` handler) — after `ensureCollectorEnrollment()`, also drain: send `FORCE_FLUSH` internally or call `uploadQueue.drain(uploadJob)`. This retries queued jobs on the ~25s cadence.
- [ ] **[verify]** Kill the API, browse (jobs queue), restart API, confirm the next keepalive tick drains and rows land in `observations`.

### Phase 7 — Tier promotion path (MAJOR, decision-gated)

- [ ] **[major]** Per §6 decision, either (a) have the backend return the collector's real trust tier on enroll/token and refresh it in the extension, or (b) relax the client `tier < 2` gate to allow tier-1 uploads. Until resolved, tier-1 collectors will store locally (now working after Phase 3) but not upload.
- [ ] **[verify]** End-to-end with a tier-2 collector: browse x.com → confirm HTTP 202 in SW logs and:
  ```bash
  psql -c "select observation_id, first_collector_id, dp_epsilon, created_at from observations order by created_at desc limit 5;"
  # expect fresh rows with first_collector_id == your enrolled collector
  ```

### Phase 8 — Cleanup

- [ ] **[minor]** `extension/src/modules/observations/collector.ts:93` — the dormant DOM `ObservationCollector` also emits `OBSERVATION_BATCH`; either remove it or ensure it flows through the same handler. Confirm it isn't imported by `x-feed.ts`.
- [ ] **[minor]** `extension/src/modules/sync/api-client.ts:141` — fix or remove the phantom `POST /v1/shield/scores/bulk` (404s); the real route is `GET /v1/shield/account-scores` (score-sync path). Score fetch is separate from upload sync.

---

## 6. Open decisions (need the user's call)

1. **`media_urls` / `location` / `bot_score` / `session_id` — drop or extend DTO?**
   These four `StoredObservation` fields have no `ObservationItemDto` home and are whitelist-rejected (proven → 400).
   **Recommendation:** drop `media_urls`, `location`, `bot_score`, `session_id` from the wire body (keep locally if needed for UI), since they aren't in the backend ingest model. Adding them to the DTO requires downstream column/consumer work (writers, queue payload) that's out of scope for restoring sync. Confirm before Phase 2.

2. **Tier-1 upload policy — promotion vs. relaxed gate?**
   Fresh collectors enroll as tier 1 and the extension self-blocks uploads with no promotion path (`api-client.ts:74`, `collector-enrollment.service.ts:66`). ADR-010 says tier 1 = local-only.
   **Recommendation:** keep tier 1 local-only (respect ADR-010) and add a **backend-driven promotion**: have `POST /v1/collectors/token` (or a `GET /v1/collectors/me`) return the collector's current `trust_tier`, and refresh `tierStore` from it on each keepalive. This preserves the privacy model while giving a real path to tier 2. Alternative (relax the client gate to allow tier-1 uploads) contradicts ADR-010 — do **not** do this without an explicit ADR change. Need the user to confirm the promotion mechanism (what actually earns a collector tier 2).

3. **`dp_epsilon` source of truth.**
   The DTO requires `dp_epsilon ∈ [0.1,10.0]` but `StoredObservation` has no such field. It must come from the DP-noise mechanism actually applied client-side.
   **Recommendation:** source it from `dp-noise.ts` (the epsilon actually spent per observation) and persist it on `StoredObservation` so the stored value equals the uploaded value. Confirm this is the correct provenance (vs. a fixed per-tier budget).

4. **Collector-JWT under-claiming (out of scope for upload sync, blocks score fetch).**
   The collector JWT lacks `role` and `trust_score_band`, so it 403s on `@RequiredTier('hunter')` (`shield.controller.ts:47`) and is role-less for `@Roles` routes (`roles.guard.ts`). Also `@CollectorOrCommunity` is missing from the installed `@dissipate/common` (`stats.controller.ts:3` — stale workspace lib).
   **Recommendation:** track separately; add `role:'collector'` + resolve `trust_score_band` from the collectors table in `TierGuard`/`RolesGuard` (mirror the community-user path), and rebuild/relink `@dissipate/common`. Not required to make observation upload work, but required before score-sync functions.

**Verified against source:** every file:line claim above was read directly (`handlers.ts:47-92`, `x-feed.ts:63`, `api-client.ts:65-165`, `sync/handlers.ts:24-40`, `upload.ts:13-30`, `observation.types.ts:41-76`, `observation-item.dto.ts:45-116`, `batch-observation.dto.ts`, `router.ts:66-71`, `service-worker.ts:140-198`). The runtime 400→202 result and the DB row landing (`first_collector_id` match) are the decisive proof that auth/routing/persistence are healthy and the schema + missing handler are the failures.
