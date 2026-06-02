# Embedding Differential Privacy Migration

Audit Findings #13 + #14. This document records:

1. The decision to use the **Laplace** mechanism (not Gaussian) per ADR-006.
2. The decision to apply DP noise **on-device in the extension** before
   transmission, and what the server enforces in the interim.

## Current implementation state (as of this commit)

The project's embedding pipeline is partially built: the `embeddings`,
`media_fingerprints`, and `accounts.profile_embedding` schema columns exist
and are explicitly typed as **DP-noised** vectors (see
`src/infrastructure/database/schema/embeddings.schema.ts`,
`accounts.schema.ts`). The `embeddings.dp_epsilon` column is NOT NULL — the
schema refuses to store an embedding without recording the privacy budget
used to produce it.

There is **no live code path that writes to these tables** in the current
worktree. Workers under `apps/analysis-pipeline/` reference `dp_epsilon` in
the dedup payload but no embedding-producing worker has been merged. The
extension's `dp-noise.ts` is owned by a parallel work-stream and at the time
of writing has not landed either.

This means there is **no double-noising bug to fix today** (Finding #14
caught a documented intent, not a live code path). What we DO fix here:

- Lock the noise distribution to **Laplace** in `libs/crypto/src/dp-noise.ts`.
  No Gaussian sampler exists in the public surface, so any future worker is
  steered to the correct mechanism by the only available helper.
- Document the architectural invariant so the extension and worker
  work-streams cannot accidentally introduce server-side noising.

## Required invariants

The following invariants are NORMATIVE per ADR-006 and the audit findings:

1. **Distribution.** All DP noise added to behavioural features and
   embedding vectors MUST be Laplace(0, b) with `b = sensitivity / epsilon`.
   Gaussian noise is NOT permitted (it provides only (ε, δ)-DP and is weaker
   than Laplace at δ=0). The `libs/crypto/src/dp-noise.ts` module is the
   sanctioned implementation.

2. **Origin.** Noise MUST be applied on-device, in the browser extension's
   Web Worker, BEFORE the embedding is transmitted to the server. Per
   ADR-006: *"the server never receives unnoised behavioural features from
   any individual user."*

3. **No re-noising.** The server MUST NOT add additional noise to an
   already-noised embedding. Doubling the noise inflates the effective
   epsilon and degrades utility without strengthening the privacy guarantee
   (composition of independent Laplace mechanisms at the same scale yields a
   wider but non-Laplace distribution; the (ε, 0)-DP claim no longer holds
   cleanly).

4. **Budget accounting.** Every embedding stored on the server MUST be
   accompanied by the `dp_epsilon` used to produce it. The server adds the
   value to the per-collector daily ledger (Finding #7) so cumulative
   privacy loss is bounded.

## Migration plan

### Phase 0 — current (this commit)

- `dp-noise.ts` ships the Laplace sampler (server-side library) for use by
  tests, fixtures, and any future migration tools. It is NOT wired into a
  live ingestion path.
- The ingestion validator (`observation.validator.ts`) already enforces
  `dp_epsilon NOT NULL` and `0.1 ≤ dp_epsilon ≤ 10`. Submissions without
  evidence of DP application are rejected.
- The epsilon-budget ledger atomically caps cumulative epsilon per collector
  per day (Finding #7).

### Phase 1 — extension produces noised embeddings (owned by extension WS)

- Extension worker computes the embedding locally (CLIP / MiniLM via WASM).
- Extension applies `laplaceNoiseVector` with epsilon-per-component sized to
  the per-day budget AND the model dimensionality.
- Submission payload includes the noised vector and the chosen `dp_epsilon`.

### Phase 2 — server stores noised embeddings only

- Embeddings repository inserts rows AS PROVIDED by the client. There is no
  server-side `addNoise()` call in the production path.
- An invariant test (`scripts/privacy-checks/no-raw-embeddings.js`) asserts
  the server contains no code path that samples noise for storage.

### Phase 3 — retire any server-side noise utilities from prod code

- If a Phase-1/2 transitional path ever ships server-side noising for
  legacy clients, it MUST live behind a feature flag and be retired before
  GA.

## What if a server-side noise call appears in PR review?

Reject the change. Cite this document and ADR-006. The only acceptable
server-side `laplaceSample` calls are in:

- Tests / fixtures
- One-off data-migration scripts that re-noise historical pre-DP rows
  before a back-fill (must be approved by privacy lead, documented, and
  removed after the back-fill).

## Code references

- `libs/crypto/src/dp-noise.ts` — Laplace sampler.
- `docs/decisions/006-hmac-dp-over-k-anonymity.md` — ADR-006.
- `apps/api/src/app/modules/observation/budget/epsilon-budget.service.ts` —
  Per-collector daily epsilon budget enforcement.
