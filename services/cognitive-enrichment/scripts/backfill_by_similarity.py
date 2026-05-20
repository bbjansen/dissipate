#!/usr/bin/env python3
"""Backfill enrichment via embedding similarity.

Finds unenriched observations that have embeddings, matches them to
their nearest enriched neighbor, and propagates the enrichment if
similarity exceeds a threshold.

Also runs HDBSCAN clustering to assign cluster IDs for network analysis.

Usage:
    docker exec dissipate-cognitive-worker python /app/scripts/backfill_by_similarity.py

    Or directly:
    DATABASE_URL=postgresql://... python scripts/backfill_by_similarity.py
"""
from __future__ import annotations

import asyncio
import json
import os
import sys
import time
from dataclasses import dataclass

import asyncpg
import numpy as np


class _JSONEncoder(json.JSONEncoder):
    """Handle asyncpg UUID and other non-serializable types."""
    def default(self, o):
        if hasattr(o, '__str__') and 'UUID' in type(o).__name__:
            return str(o)
        return super().default(o)


def _to_plain_dict(val) -> dict:
    """Convert asyncpg JSONB result to plain Python dict."""
    if isinstance(val, str):
        return json.loads(val)
    if isinstance(val, dict):
        return json.loads(json.dumps(val, cls=_JSONEncoder))
    return {}


# ---------------------------------------------------------------------------
# Config
# ---------------------------------------------------------------------------

DATABASE_URL = os.environ.get(
    "DATABASE_URL",
    "postgresql://dissipate:dissipate_dev@localhost:5432/dissipate_dev",
)

# Cosine similarity threshold for propagation
# 0.85 = very similar (near-duplicate), 0.70 = topically related
PROPAGATION_THRESHOLD = 0.65
CLUSTER_MIN_SIZE = 3
BATCH_SIZE = 100


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------

def cosine_similarity(a: np.ndarray, b: np.ndarray) -> float:
    dot = np.dot(a, b)
    norm = np.linalg.norm(a) * np.linalg.norm(b)
    return float(dot / norm) if norm > 0 else 0.0


def parse_pgvector(raw: str) -> np.ndarray:
    """Parse pgvector string format '[0.1,0.2,...]' to numpy array."""
    return np.array([float(x) for x in raw.strip("[]").split(",")])


@dataclass
class EmbeddedObs:
    observation_id: str
    embedding: np.ndarray
    narrative_domain: str | None
    enrichment_raw: dict | None


# ---------------------------------------------------------------------------
# Main
# ---------------------------------------------------------------------------

async def main():
    print(f"Connecting to {DATABASE_URL.split('@')[1]}...")
    pool = await asyncpg.create_pool(DATABASE_URL, min_size=2, max_size=5)

    # Step 1: Load all observations with embeddings
    print("Loading embeddings...")
    rows = await pool.fetch("""
        SELECT observation_id, embedding::text, narrative_domain, enrichment_raw
        FROM observations
        WHERE embedding IS NOT NULL
        ORDER BY created_at
    """)

    observations: list[EmbeddedObs] = []
    for row in rows:
        obs = EmbeddedObs(
            observation_id=str(row["observation_id"]),
            embedding=parse_pgvector(row["embedding"]),
            narrative_domain=row["narrative_domain"],
            enrichment_raw=_to_plain_dict(row["enrichment_raw"]) if row["enrichment_raw"] else None,
        )
        observations.append(obs)

    enriched = [o for o in observations if o.narrative_domain is not None and o.enrichment_raw is not None]
    unenriched = [o for o in observations if o.narrative_domain is None]

    print(f"  Total with embeddings: {len(observations)}")
    print(f"  Enriched (anchors):    {len(enriched)}")
    print(f"  Unenriched (targets):  {len(unenriched)}")
    print()

    if not enriched or not unenriched:
        print("Nothing to propagate.")
        await pool.close()
        return

    # Step 2: Build anchor matrix for fast similarity computation
    print("Building similarity index...")
    anchor_ids = [o.observation_id for o in enriched]
    anchor_embeddings = np.stack([o.embedding for o in enriched])
    anchor_norms = np.linalg.norm(anchor_embeddings, axis=1, keepdims=True)
    anchor_normalized = anchor_embeddings / np.where(anchor_norms > 0, anchor_norms, 1)

    # Step 3: For each unenriched observation, find nearest enriched neighbor
    print(f"Finding nearest enriched neighbors for {len(unenriched)} observations...")
    propagated = 0
    skipped_low_sim = 0
    t0 = time.monotonic()

    updates: list[tuple[str, dict, float, str]] = []  # (obs_id, enrichment, similarity, anchor_id)

    for i, target in enumerate(unenriched):
        target_norm = np.linalg.norm(target.embedding)
        if target_norm == 0:
            continue
        target_normalized = target.embedding / target_norm

        # Cosine similarity with all anchors (vectorized)
        similarities = anchor_normalized @ target_normalized
        best_idx = int(np.argmax(similarities))
        best_sim = float(similarities[best_idx])

        if best_sim >= PROPAGATION_THRESHOLD:
            anchor = enriched[best_idx]
            updates.append((
                target.observation_id,
                anchor.enrichment_raw,
                best_sim,
                anchor.observation_id,
            ))
            propagated += 1
        else:
            skipped_low_sim += 1

        if (i + 1) % 100 == 0:
            elapsed = time.monotonic() - t0
            print(f"  Processed {i + 1}/{len(unenriched)} ({elapsed:.1f}s) — {propagated} matches, {skipped_low_sim} below threshold")

    elapsed = time.monotonic() - t0
    print(f"\nSimilarity search complete in {elapsed:.1f}s")
    print(f"  Matches (>= {PROPAGATION_THRESHOLD}): {propagated}")
    print(f"  Below threshold:                       {skipped_low_sim}")
    print()

    if not updates:
        print("No matches above threshold. Try lowering PROPAGATION_THRESHOLD.")
        await pool.close()
        return

    # Step 4: Write propagated enrichments to DB
    print(f"Writing {len(updates)} propagated enrichments...")
    written = 0

    for batch_start in range(0, len(updates), BATCH_SIZE):
        batch = updates[batch_start:batch_start + BATCH_SIZE]
        async with pool.acquire() as conn:
            for obs_id, enrichment, similarity, anchor_id in batch:
                # Mark as propagated (not original LLM enrichment)
                enrichment_copy = {**enrichment}
                enrichment_copy["_propagated_from"] = str(anchor_id)
                enrichment_copy["_propagation_similarity"] = round(similarity, 4)
                enrichment_copy["_model"] = f"propagated:{enrichment_copy.get('_model', 'unknown')}"

                try:
                    await conn.execute("""
                        UPDATE observations SET
                            narrative_domain = $2,
                            narrative_topic = $3,
                            narrative_category = $2,
                            manipulation_tactics = $4,
                            criminal_indicators = $5,
                            criminal_severity = $6,
                            threat_level = $7,
                            threat_actor_type = $8,
                            actor_sophistication = $9,
                            content_format = $10,
                            enrichment_raw = $11,
                            llm_enriched_at = now(),
                            llm_provider = $12
                        WHERE observation_id = $1
                    """,
                        obs_id,
                        enrichment_copy.get("narrative_domain", "other"),
                        enrichment_copy.get("narrative_topic", "unclassified"),
                        enrichment_copy.get("manipulation_tactics", ["none"]),
                        enrichment_copy.get("criminal_indicators", ["none"]),
                        enrichment_copy.get("criminal_severity", "none"),
                        enrichment_copy.get("threat_level", "none"),
                        enrichment_copy.get("threat_actor_type", "none"),
                        enrichment_copy.get("actor_sophistication", "amateur"),
                        enrichment_copy.get("content_format", "text_only"),
                        json.dumps(enrichment_copy, cls=_JSONEncoder),
                        f"propagated (sim={similarity:.3f} from {anchor_id[:8]})",
                    )
                    written += 1
                except Exception as exc:
                    print(f"  Error writing {obs_id}: {exc}")

        print(f"  Written {written}/{len(updates)}...")

    print(f"\nDone. Propagated enrichment to {written} observations.")

    # Step 5: Cluster analysis (optional — show what clusters look like)
    print("\n=== Cluster Analysis ===")
    try:
        from sklearn.cluster import HDBSCAN

        all_embeddings = np.stack([o.embedding for o in observations])
        all_norms = np.linalg.norm(all_embeddings, axis=1, keepdims=True)
        all_normalized = all_embeddings / np.where(all_norms > 0, all_norms, 1)

        clusterer = HDBSCAN(min_cluster_size=CLUSTER_MIN_SIZE, metric="euclidean")
        labels = clusterer.fit_predict(all_normalized)

        n_clusters = len(set(labels)) - (1 if -1 in labels else 0)
        n_noise = list(labels).count(-1)
        print(f"  Clusters found: {n_clusters}")
        print(f"  Noise points:   {n_noise}")
        print(f"  Clustered:      {len(labels) - n_noise}")

        # Show top clusters by size
        from collections import Counter
        cluster_counts = Counter(l for l in labels if l >= 0)
        for cluster_id, count in cluster_counts.most_common(10):
            # Find the dominant domain in this cluster
            cluster_obs = [observations[i] for i, l in enumerate(labels) if l == cluster_id]
            domains = [o.narrative_domain for o in cluster_obs if o.narrative_domain]
            domain_str = Counter(domains).most_common(1)[0][0] if domains else "unknown"
            print(f"    Cluster {cluster_id}: {count} posts, dominant domain: {domain_str}")

    except ImportError:
        print("  sklearn not available — skipping HDBSCAN clustering")

    await pool.close()


if __name__ == "__main__":
    asyncio.run(main())
