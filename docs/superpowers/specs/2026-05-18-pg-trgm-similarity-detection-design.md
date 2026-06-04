# pg_trgm Similarity Detection Integration

**Date:** 2026-05-18
**Status:** Draft
**Scope:** Phase 1 — Detection signals + campaign consolidation (Phase 2: analyst retrieval is a separate spec)

## Goal

Integrate PostgreSQL pg_trgm trigram similarity into the campaign detection pipeline to catch coordinated inauthentic behavior that uses text paraphrasing, hashtag variants, and hashtag set overlap — patterns that currently evade exact-hash detection.

## Background

Layer 1 campaign detection uses exact `text_hash` matching for co-tweet detection. This catches identical posts but misses template variations: minor word swaps, emoji changes, punctuation differences, and hashtag obfuscation (`#ElectionFraud` vs `#ElectionFaudl`). CIB actors routinely exploit this gap.

pg_trgm is already enabled (`0001_extensions.sql`) and a GIN trigram index exists on `observations.text_excerpt`. However, no detection signal or query currently uses trigram similarity. This spec operationalizes the existing infrastructure.

### Research Basis

- CIB text similarity networks use thresholds of 0.7+ for cosine similarity with 1-day sliding windows ([Arxiv 2505.10867](https://arxiv.org/html/2505.10867v1))
- pg_trgm defaults: 0.3 general, 0.6 word similarity, 0.5 strict word similarity ([PostgreSQL docs](https://www.postgresql.org/docs/current/pgtrgm.html))
- Trigram similarity scores lower than cosine on paraphrased content — a 0.6 trigram threshold is roughly equivalent to 0.7 cosine for CIB detection
- DP noise is applied to embeddings, not to `text_excerpt` (which is truncated, not perturbed) — no threshold compensation needed

### Extension Decision

**pg_trgm only.** smlar was evaluated for array-level similarity but rejected:

- No confirmed PostgreSQL 16 compatibility
- Not shipped in `timescale/timescaledb-ha:pg16` image
- Maintained on a personal git server, not a contrib extension
- Pure-SQL `array_jaccard()` function achieves equivalent results without an additional extension

## Architecture

### Where Similarity Fits in the Detection Pipeline

```
OBSERVATION INGESTED
    |
    v
Layer 1: Statistical Detection (near real-time)
    |-- co_tweet (exact text_hash match)         [EXISTING]
    |-- co_link (shared URL in urls[])           [EXISTING]
    |-- co_reply (shared reply_to_id)            [EXISTING]
    |-- burst (posting rate spike)               [EXISTING]
    |-- temporal_co_action (temporal proximity)   [EXISTING]
    |-- co_text_paraphrase (trigram similarity)   [NEW]
    |-- co_hashtag_variant (hashtag trigram)      [NEW]
    |
    v
Layer 2: Graph Analysis (batch, 15-min cycle)
    |-- Leiden community detection               [EXISTING]
    |
    v
Layer 4: Campaign Consolidation
    |-- Jaccard on member_account_ids            [EXISTING]
    |-- Jaccard on primary_hashtags[]            [NEW]
    |-- Narrative similarity via pg_trgm          [NEW]
    |
    v
CAMPAIGN CANDIDATE (state: candidate | detected)
```

### Data Flow

1. Observation arrives via `ingest.valid` queue
2. Layer 1 runs all signals (including new ones) against recent observations
3. New signals produce `SuspicionFlag` entries with `type`, `confidence`, `peer_ids`
4. Flags feed into campaign candidate scoring (`confidence_content` dimension)
5. Layer 4 consolidation uses `array_jaccard()` to merge campaigns with similar hashtag/URL sets
6. Narrative similarity links related campaigns for analyst context

## New Detection Signals

### Signal: `co_text_paraphrase`

**Purpose:** Detect coordinated posting of paraphrased text (template variations).

**Trigger:** 3+ distinct `platform_author_id`s post text with trigram similarity above threshold within a sliding time window on the same platform.

**Query:**

```sql
SELECT o2.platform_author_id,
       similarity(o2.text_excerpt, $1) AS sim_score
FROM observations o2
WHERE o2.platform = $2
  AND o2.observed_at BETWEEN $3 AND ($3 + interval '1 hour')
  AND o2.text_excerpt % $1
  AND similarity(o2.text_excerpt, $1) > $4  -- threshold from selector_configs
  AND o2.platform_author_id != $5           -- exclude self
  AND o2.deleted_at IS NULL
  AND length(o2.text_excerpt) > 30          -- skip very short texts (high false positive rate)
```

**Parameters:**

- `$1`: `text_excerpt` of incoming observation
- `$2`: platform
- `$3`: `observed_at` minus window offset
- `$4`: similarity threshold (default 0.6, configurable)
- `$5`: `platform_author_id` of incoming observation

**Confidence calculation:**

```python
avg_similarity = mean(sim_scores)
peer_scale = min(1.0, len(peers) / 8)
confidence = avg_similarity * peer_scale
```

Rationale: confidence scales with both text similarity strength and number of coordinated accounts. 8 peers = maximum confidence contribution from this signal.

**Output:**

```python
SuspicionFlag(
    type="co_text_paraphrase",
    confidence=confidence,  # 0.0-1.0
    peer_ids=[...],
    signal_key=text_excerpt[:60],  # truncated for logging
)
```

**Minimum text length:** 30 characters. Shorter excerpts produce unreliable trigram scores (common greetings, single-word posts match everything).

**Scoring integration:** Contributes to `confidence_content` dimension in campaign scoring.

### Signal: `co_hashtag_variant`

**Purpose:** Detect coordinated use of hashtag variants (typos, obfuscation, localization).

**Query:**

```sql
WITH recent_hashtags AS (
  SELECT DISTINCT
    unnest(hashtags) AS tag,
    platform_author_id,
    observed_at
  FROM observations
  WHERE platform = $1
    AND observed_at BETWEEN $2 AND ($2 + interval '1 hour')
    AND hashtags IS NOT NULL
    AND deleted_at IS NULL
)
SELECT h1.tag AS tag_a, h2.tag AS tag_b,
       similarity(h1.tag, h2.tag) AS sim,
       array_agg(DISTINCT h1.platform_author_id) ||
       array_agg(DISTINCT h2.platform_author_id) AS authors
FROM recent_hashtags h1
JOIN recent_hashtags h2
  ON h1.tag != h2.tag
  AND h1.tag < h2.tag                          -- avoid duplicate pairs
  AND similarity(h1.tag, h2.tag) > $3          -- threshold (default 0.8)
  AND h1.platform_author_id != h2.platform_author_id
GROUP BY h1.tag, h2.tag
HAVING count(DISTINCT h1.platform_author_id) +
       count(DISTINCT h2.platform_author_id) >= 3;
```

**Parameters:**

- `$1`: platform
- `$2`: window start
- `$3`: similarity threshold (default 0.8, configurable)

**Threshold rationale:** Hashtags are short strings (typically 5-30 characters). A 0.8 threshold on short strings catches typo-level variations while avoiding false matches between unrelated hashtags. This is higher than the 0.6 text threshold because shorter strings have fewer trigrams — a single character difference has more impact.

**Confidence:** 0.5 (fixed). Hashtag variant detection is inherently probabilistic — variant patterns could be organic typos. The fixed confidence prevents this signal from dominating campaign scoring.

**Output:**

```python
SuspicionFlag(
    type="co_hashtag_variant",
    confidence=0.5,
    peer_ids=[...],
    signal_key=f"{tag_a}~{tag_b}",
)
```

**Execution frequency:** This signal runs per-observation like other Layer 1 signals, but only for observations that have a non-empty `hashtags[]` array. The query scans a 1-hour window of hashtags centered on the incoming observation's `observed_at` timestamp.

## Array Jaccard Function

**Purpose:** Compute set similarity on `text[]` arrays (hashtags, URLs, narratives) for campaign consolidation and linking.

```sql
CREATE OR REPLACE FUNCTION array_jaccard(a text[], b text[])
RETURNS float
LANGUAGE sql IMMUTABLE STRICT PARALLEL SAFE
AS $$
  SELECT CASE
    WHEN a IS NULL OR b IS NULL THEN 0.0
    WHEN array_length(union_arr, 1) IS NULL OR array_length(union_arr, 1) = 0 THEN 0.0
    ELSE array_length(inter_arr, 1)::float / array_length(union_arr, 1)::float
  END
  FROM (
    SELECT
      ARRAY(SELECT unnest(a) INTERSECT SELECT unnest(b)) AS inter_arr,
      ARRAY(SELECT unnest(a) UNION SELECT unnest(b)) AS union_arr
  ) t
$$;
```

**Properties:** `IMMUTABLE` (deterministic), `STRICT` (returns NULL on NULL input), `PARALLEL SAFE` (can run in parallel queries).

**Usage in consolidation:**

- Existing: `array_jaccard(member_account_ids_a, member_account_ids_b) > 0.4` → merge
- New: `array_jaccard(primary_hashtags_a, primary_hashtags_b) > 0.5 AND temporal_overlap` → merge
- New: `array_jaccard(primary_urls_a, primary_urls_b) > 0.5 AND temporal_overlap` → merge

This catches account-rotation campaigns where the same hashtag cluster is pushed by entirely different account sets across time windows.

## Campaign Consolidation Enhancement

### Current Merge Logic (Layer 4)

```python
# candidate.py — existing
jaccard = len(existing_members & new_members) / len(existing_members | new_members)
if jaccard > 0.4:
    merge_into_existing()
```

### Enhanced Merge Logic

```python
# candidate.py — enhanced
member_jaccard = array_jaccard(existing.member_account_ids, new.member_account_ids)
hashtag_jaccard = array_jaccard(existing.primary_hashtags, new.primary_hashtags)
url_jaccard = array_jaccard(existing.primary_urls, new.primary_urls)

# Original merge condition
if member_jaccard > 0.4:
    merge_into_existing()

# New: hashtag/URL cluster similarity with temporal overlap
elif (hashtag_jaccard > 0.5 or url_jaccard > 0.5) and temporal_overlap(existing, new):
    merge_into_existing()
```

Temporal overlap is defined as: the two campaigns' `[first_seen, last_seen]` intervals overlap by at least 1 hour.

## Narrative Similarity for Campaign Linking

**Purpose:** Link related campaigns by narrative theme similarity. Not a merge — a "related campaigns" association for analyst context.

**Query:**

```sql
SELECT c2.campaign_id,
       MAX(similarity(n1, n2)) AS best_narrative_sim
FROM campaigns c1
CROSS JOIN LATERAL unnest(c1.primary_narratives) AS n1
JOIN campaigns c2 ON c2.campaign_id != c1.campaign_id
CROSS JOIN LATERAL unnest(c2.primary_narratives) AS n2
WHERE c1.campaign_id = $1
  AND c2.status NOT IN ('retracted', 'archived')
  AND similarity(n1, n2) > 0.5
GROUP BY c2.campaign_id
ORDER BY best_narrative_sim DESC
LIMIT 10;
```

This runs on-demand when an analyst views a campaign, not as part of automated detection. Results are presented as "Related Campaigns" in the dashboard.

## Database Changes

### Migration: Trigram Index (idempotent)

```sql
-- Ensure GIN trigram index exists on text_excerpt
CREATE INDEX IF NOT EXISTS idx_obs_text_trgm
  ON observations USING gin (text_excerpt gin_trgm_ops);
```

Note: this index may already exist from the original schema. The migration is idempotent.

### Migration: Array Jaccard Function

```sql
CREATE OR REPLACE FUNCTION array_jaccard(a text[], b text[])
RETURNS float
LANGUAGE sql IMMUTABLE STRICT PARALLEL SAFE
AS $$
  SELECT CASE
    WHEN a IS NULL OR b IS NULL THEN 0.0
    WHEN array_length(union_arr, 1) IS NULL OR array_length(union_arr, 1) = 0 THEN 0.0
    ELSE array_length(inter_arr, 1)::float / array_length(union_arr, 1)::float
  END
  FROM (
    SELECT
      ARRAY(SELECT unnest(a) INTERSECT SELECT unnest(b)) AS inter_arr,
      ARRAY(SELECT unnest(a) UNION SELECT unnest(b)) AS union_arr
  ) t
$$;
```

### Migration: Edge Type

Add `co_text_paraphrase` and `co_hashtag_variant` to the `edge_type` enum:

```sql
ALTER TYPE edge_type ADD VALUE IF NOT EXISTS 'co_text_paraphrase';
ALTER TYPE edge_type ADD VALUE IF NOT EXISTS 'co_hashtag_variant';
```

### Configuration: `selector_configs` Rows

| Key                                    | Default | Description                                                        |
| -------------------------------------- | ------- | ------------------------------------------------------------------ |
| `similarity.text_detection_threshold`  | `0.6`   | Minimum trigram similarity for `co_text_paraphrase` signal         |
| `similarity.text_retrieval_threshold`  | `0.4`   | Minimum trigram similarity for analyst lexical retrieval (Phase 2) |
| `similarity.hashtag_variant_threshold` | `0.8`   | Minimum trigram similarity for `co_hashtag_variant` signal         |
| `similarity.hashtag_jaccard_merge`     | `0.5`   | Minimum Jaccard for hashtag-based campaign merge                   |
| `similarity.url_jaccard_merge`         | `0.5`   | Minimum Jaccard for URL-based campaign merge                       |
| `similarity.narrative_link_threshold`  | `0.5`   | Minimum trigram similarity for narrative-based campaign linking    |
| `similarity.min_text_length`           | `30`    | Minimum `text_excerpt` length for paraphrase detection             |
| `similarity.paraphrase_window_hours`   | `1`     | Time window for paraphrase co-occurrence                           |
| `similarity.hashtag_window_hours`      | `1`     | Time window for hashtag variant co-occurrence                      |
| `similarity.min_authors`               | `3`     | Minimum distinct authors to trigger signal                         |

All thresholds are runtime-configurable via the `selector_configs` table. No redeployment needed to tune.

## Files Modified

### Python (Campaign Detection Service)

| File                                                                      | Change                                                                        |
| ------------------------------------------------------------------------- | ----------------------------------------------------------------------------- |
| `services/campaign-detection/src/campaign_detection/layer1/co_signals.py` | Add `detect_co_text_paraphrase()` and `detect_co_hashtag_variant()` functions |
| `services/campaign-detection/src/campaign_detection/layer1/main.py`       | Wire new signals into the Layer 1 signal loop                                 |
| `services/campaign-detection/src/campaign_detection/candidate.py`         | Add hashtag/URL Jaccard merge conditions                                      |
| `services/campaign-detection/src/campaign_detection/scoring.py`           | Include new signal types in `confidence_content` calculation                  |
| `services/campaign-detection/src/campaign_detection/config.py`            | Add similarity config keys with defaults                                      |

### SQL (Migrations)

| File                                           | Change                                                                      |
| ---------------------------------------------- | --------------------------------------------------------------------------- |
| New migration: `XXXX_similarity_functions.sql` | `array_jaccard()` function, edge type additions, trigram index (idempotent) |

### TypeScript (API — optional, for narrative linking)

| File                                                                 | Change                                                               |
| -------------------------------------------------------------------- | -------------------------------------------------------------------- |
| `apps/api/src/app/modules/dashboard/campaign/campaign.repository.ts` | Add `findRelatedCampaigns()` method using narrative similarity query |

## Testing

### Unit Tests (Python)

- `test_co_text_paraphrase`: verify signal fires when 3+ authors post similar text above threshold
- `test_co_text_paraphrase_below_threshold`: verify no signal when similarity is below threshold
- `test_co_text_paraphrase_short_text`: verify no signal when text < 30 chars
- `test_co_hashtag_variant`: verify signal fires on variant hashtags from 3+ authors
- `test_co_hashtag_variant_exact_match_excluded`: verify exact hashtag matches don't double-count with co-tweet
- `test_array_jaccard_merge`: verify campaign merge on hashtag set similarity
- `test_array_jaccard_no_temporal_overlap`: verify no merge without temporal overlap
- `test_narrative_similarity`: verify related campaigns query returns correct results

### Integration Tests

- End-to-end: ingest observations with paraphrased text → verify campaign candidate created with `co_text_paraphrase` signal
- End-to-end: ingest observations with variant hashtags → verify `co_hashtag_variant` signal
- Performance: trigram query on 1M observations completes within 500ms (GIN index)

## Performance Considerations

- **GIN trigram index**: adds ~20-30% storage overhead on `text_excerpt` column. Acceptable given the column is already indexed.
- **Layer 1 query latency**: trigram similarity with GIN index: ~5-20ms per query on 1M rows. This runs per observation but only for observations with `text_excerpt` length > 30.
- **Hashtag variant detection**: batch query over 1-hour window. Scans unnested hashtags with trigram comparison. Expected ~50-100ms per batch.
- **`array_jaccard()`**: runs during consolidation (not hot path). Jaccard on two arrays of 10-50 elements: sub-millisecond.

## Out of Scope (Phase 2)

- Three-lane retrieval engine (lexical + symbolic + dense)
- Analyst search UI with fuzzy text search
- MMR reranking
- HyDE integration
- Related campaigns dashboard panel (query exists but UI is Phase 2)
