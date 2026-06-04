# GDPR Article 17 Deletion Cascade

Audit Finding #28. Implements the right-to-erasure (GDPR Art. 17) by
cascading deletion across every table that holds personal data linked to a
collector.

## Cascade table list

When `DELETE /v1/collector/data` is invoked (or the equivalent admin
trigger), the executor `DeletionCascadeExecutor.execute()` operates on each
of the following tables. Tables are listed in dependency order so child
records are removed before parents.

| Order | Table                   | Selector                                                                          | Action                                                  |
| ----- | ----------------------- | --------------------------------------------------------------------------------- | ------------------------------------------------------- |
| 1     | `embeddings`            | `observation_id` in collector's observations                                      | DELETE                                                  |
| 2     | `media_fingerprints`    | `observation_id` in collector's observations                                      | DELETE                                                  |
| 3     | `edges`                 | `source_platform_author_id` or `target_platform_author_id` of collector's authors | DELETE                                                  |
| 4     | `campaign_observations` | `observation_id` in collector's observations                                      | DELETE                                                  |
| 5     | `observations`          | `first_collector_id = $collector AND collector_count = 1`                         | SOFT-DELETE (default) or DELETE                         |
| 6     | `events_log`            | `collector_id = $collector`                                                       | Tombstone: NULL `raw_payload`, anonymise `collector_id` |
| 7     | `outbox`                | `payload::text LIKE '%$collector%'`                                               | DELETE                                                  |
| 8     | `dp_epsilon_ledger`     | `collector_id = $collector`                                                       | DELETE                                                  |
| 9     | `collectors`            | `collector_id = $collector`                                                       | SOFT-DELETE (default) or DELETE                         |
| 10    | `campaigns`             | `campaign_id` in affected set                                                     | UPDATE `observation_count` decrement                    |

All of steps 1–9 run inside a single PostgreSQL transaction so the cascade
is atomic: a partial failure leaves the database in the pre-deletion state.
Step 10 runs outside the transaction (additive-only update, safe to retry).

## Coverage versus prior implementation

The pre-fix executor touched only steps 5 (observations) and 6 (events).
Findings #28 explicitly enumerated 6+ missed tables. This implementation
adds the following tables that were previously missed:

1. `embeddings`
2. `media_fingerprints`
3. `edges`
4. `campaign_observations`
5. `outbox`
6. `dp_epsilon_ledger`
7. `collectors` (the row itself, not just metadata flags)

The pre-existing helper `src/infrastructure/database/gdpr/cascade-delete.ts`
implemented most of these for a separate code path. This change brings the
NestJS-side executor to parity AND adds `dp_epsilon_ledger` and `outbox`
(which the helper had not yet covered).

## Tables INTENTIONALLY excluded

| Table              | Reason                                                                                 |
| ------------------ | -------------------------------------------------------------------------------------- |
| `accounts`         | Pseudonymized platform-author records. Not collector PII; shared across collectors.    |
| `campaigns`        | Aggregated detection output; observation_count is decremented but the row is retained. |
| `deletion_log`     | The audit record of THIS deletion — required by Art. 30 records-of-processing.         |
| `guardian_votes`   | Indexed by `guardian_id` (not collector_id); cleared via the guardian erasure flow.    |
| `model_versions`   | Operational metadata; contains no PII.                                                 |
| `selector_configs` | Operational metadata; contains no PII.                                                 |

## Regulatory hold

If `collectors.regulatory_hold = true`, the cascade STILL runs steps 1–4
(which are pure derivatives of the source observations) but observations
themselves are NOT hard-deleted. The audit log records `regulatory_hold_applied
= true` so the eventual hard-delete can be re-attempted once the hold lifts.

The caller (deletion controller) responds with `status = "queued"` and an
`estimated_completion_at` 7 days in the future. A scheduled job (see
`OutboxPublisherJob` pattern) periodically re-attempts.

## Verification

The integration test
`apps/api/test/deletion/cascade-coverage.spec.ts` populates every table
in the list, exercises the cascade, and asserts each row count returns to
zero (or the soft-delete flag is set, as appropriate).

A privacy-check script extends `scripts/privacy-checks/` to compare the
list of tables containing `collector_id` / `first_collector_id` in the
schema against this document — divergence is a CI failure.

## Code references

- `apps/api/src/app/modules/deletion/cascade/deletion-cascade.executor.ts`
- `apps/api/src/app/modules/deletion/controllers/deletion.controller.ts`
- `src/infrastructure/database/gdpr/cascade-delete.ts` (alternate code path)
- ADR-014 — data retention periods (drives the soft-delete vs hard-delete
  decision)
