# SPDX-License-Identifier: AGPL-3.0-only
"""Database persistence operations for cognitive enrichment."""
from __future__ import annotations

import json
import re
import unicodedata
from datetime import datetime, timezone
from typing import Optional

import asyncpg
import structlog

log = structlog.get_logger()

# Entity extraction emits free-text type/role (a nested two-enum object is
# unsatisfiable for the 1.7B model). Canonicalise the type here so the same
# real-world entity doesn't fragment across "Person"/"people"/"human" etc — the
# fuzzy merger is type-scoped, so a mistyped entity never merges.
_CANONICAL_ENTITY_TYPES = frozenset({
    "person", "organization", "country", "region", "location",
    "political_bloc", "political_party", "narrative", "hashtag_campaign",
    "crypto_asset", "url_domain", "event", "ideology", "military",
    "media_outlet", "social_account", "nation_state", "technology", "product",
})

_ENTITY_TYPE_SYNONYMS = {
    "people": "person", "human": "person", "individual": "person",
    "org": "organization", "company": "organization", "corporation": "organization",
    "business": "organization", "agency": "organization", "institution": "organization",
    "gov": "organization", "government": "organization",
    "nation": "country", "state": "country", "nationstate": "nation_state",
    "place": "location", "city": "location", "geo": "location",
    "party": "political_party", "bloc": "political_bloc",
    "hashtag": "hashtag_campaign", "tag": "hashtag_campaign",
    "crypto": "crypto_asset", "cryptocurrency": "crypto_asset", "coin": "crypto_asset",
    "url": "url_domain", "domain": "url_domain", "website": "url_domain", "link": "url_domain",
    "media": "media_outlet", "news": "media_outlet", "outlet": "media_outlet",
    "account": "social_account", "handle": "social_account", "user": "social_account",
    "tech": "technology", "software": "technology", "platform": "technology",
}

_LEADING_ARTICLES = ("the ", "a ", "an ")


def _canonicalize_entity_type(raw: str) -> str:
    """Fold a free-text entity type to the canonical set (fallback 'other')."""
    t = raw.replace("-", "_").replace(" ", "_").strip().lower()
    if t in _CANONICAL_ENTITY_TYPES:
        return t
    if t in _ENTITY_TYPE_SYNONYMS:
        return _ENTITY_TYPE_SYNONYMS[t]
    if t.endswith("s") and t[:-1] in _CANONICAL_ENTITY_TYPES:  # simple plural
        return t[:-1]
    return "other"


def _normalize_name(name: str) -> str:
    """Canonical dedup key: NFKC-fold, lowercase, drop a leading @/# and article,
    collapse whitespace. Merges 'the Central Bank' / 'Central  Bank' / 'central
    bank' onto one entity (plain lower().strip() kept them distinct)."""
    n = unicodedata.normalize("NFKC", name).strip().lower()
    n = n.lstrip("@#").strip()
    for art in _LEADING_ARTICLES:
        if n.startswith(art):
            n = n[len(art):]
            break
    return re.sub(r"\s+", " ", n).strip()


def _fuzzy_ratio(a: str, b: str) -> float:
    """Levenshtein similarity ratio between two strings (0.0 - 1.0).

    Uses the standard SequenceMatcher algorithm. Fast enough for
    comparing against 50 candidates per entity.
    """
    if a == b:
        return 1.0
    if not a or not b:
        return 0.0
    # Inline Levenshtein to avoid external dependency
    len_a, len_b = len(a), len(b)
    if len_a == 0 or len_b == 0:
        return 0.0
    # Quick check: if lengths differ by more than 50%, can't be > 0.85
    if abs(len_a - len_b) / max(len_a, len_b) > 0.5:
        return 0.0
    # Standard DP Levenshtein distance
    prev = list(range(len_b + 1))
    for i in range(1, len_a + 1):
        curr = [i] + [0] * len_b
        for j in range(1, len_b + 1):
            cost = 0 if a[i - 1] == b[j - 1] else 1
            curr[j] = min(curr[j - 1] + 1, prev[j] + 1, prev[j - 1] + cost)
        prev = curr
    distance = prev[len_b]
    max_len = max(len_a, len_b)
    return 1.0 - (distance / max_len)


async def fetch_observation(pool: asyncpg.Pool, observation_id: str) -> Optional[dict]:
    """Fetch observation data from the database."""
    async with pool.acquire() as conn:
        row = await conn.fetchrow(
            """
            SELECT text_excerpt, text_length, text_hash, language,
                   platform_author_id, platform_post_id
            FROM observations
            WHERE observation_id = $1
            """,
            observation_id,
        )
    if row is None:
        return None
    return dict(row)


async def update_observation(
    pool: asyncpg.Pool, observation_id: str, enrichment: dict
) -> None:
    """Write enrichment results back to the observations table."""
    async with pool.acquire() as conn:
        await conn.execute(
            """
            UPDATE observations
            SET cc_who                    = $2,
                cc_whom                   = $3,
                cc_citing                 = $4,
                cc_sentiment              = $5,
                narrative_domain          = $6,
                narrative_topic           = $7,
                narrative_category        = $6,
                emotional_valence         = $8,
                tone_labels               = $9,
                authenticity_signals      = $10,
                key_claims                = $11,
                llm_enriched_at           = $12,
                llm_provider              = $13,
                manipulation_tactics      = $14,
                scam_indicators           = $15,
                urgency_level             = $16,
                criminal_indicators       = $17,
                criminal_severity         = $18,
                exploitation_vectors      = $19,
                covert_communication      = $20,
                covert_confidence         = $21,
                threat_level              = $22,
                harm_type                 = $23,
                content_format            = $24,
                media_manipulation        = $25,
                virality_indicators       = $26,
                language_quality          = $27,
                linguistic_markers        = $28,
                target_demographic        = $29,
                call_to_action            = $30,
                target_vulnerability      = $31,
                threat_actor_type         = $32,
                actor_sophistication      = $33,
                actor_motivation          = $34,
                actor_resources           = $35,
                temporal_pattern          = $36,
                campaign_lifecycle        = $37,
                influence_mechanism       = $38,
                opsec_level               = $39,
                evasion_tactics           = $40,
                coordination_hints        = $41,
                source_credibility        = $42,
                claim_verifiability       = $43,
                author_age_range          = $44,
                author_gender_signals     = $45,
                author_socioeconomic      = $46,
                author_education_level    = $47,
                cultural_identity_signals = $48,
                religious_signals         = $49,
                geographic_signals        = $50,
                subculture_indicators     = $51,
                emoji_coded_signals       = $52,
                radicalization_stage      = $53,
                enrichment_raw            = $54
            WHERE observation_id = $1
            """,
            observation_id,
            enrichment.get("cc_who", ""),
            enrichment.get("cc_about_whom", ""),
            enrichment.get("cc_citing", ""),
            enrichment.get("cc_sentiment", "neutral"),
            enrichment.get("narrative_domain", "other"),
            enrichment.get("narrative_topic", "unclassified"),
            enrichment.get("emotional_valence", "neutral"),
            enrichment.get("tone_labels", ["informational"]),
            enrichment.get("authenticity_signals", []),
            enrichment.get("key_claims", []),
            datetime.now(timezone.utc),
            enrichment.pop("_model", "unknown"),
            enrichment.get("manipulation_tactics", ["none"]),
            enrichment.get("scam_indicators", ["none"]),
            enrichment.get("urgency_level", "none"),
            enrichment.get("criminal_indicators", ["none"]),
            enrichment.get("criminal_severity", "none"),
            enrichment.get("exploitation_vectors", ["none"]),
            enrichment.get("covert_communication", ["none"]),
            enrichment.get("covert_confidence", "none"),
            enrichment.get("threat_level", "none"),
            enrichment.get("harm_type", ["none"]),
            enrichment.get("content_format", "text_only"),
            enrichment.get("media_manipulation", ["none"]),
            enrichment.get("virality_indicators", ["none"]),
            enrichment.get("language_quality", "native"),
            enrichment.get("linguistic_markers", ["none"]),
            enrichment.get("target_demographic", "general"),
            enrichment.get("call_to_action", "none"),
            enrichment.get("target_vulnerability", ["none"]),
            enrichment.get("threat_actor_type", "none"),
            enrichment.get("actor_sophistication", "amateur"),
            enrichment.get("actor_motivation", ["none"]),
            enrichment.get("actor_resources", "individual"),
            enrichment.get("temporal_pattern", "none"),
            enrichment.get("campaign_lifecycle", "none"),
            enrichment.get("influence_mechanism", ["none"]),
            enrichment.get("opsec_level", "none"),
            enrichment.get("evasion_tactics", ["none"]),
            enrichment.get("coordination_hints", ["none"]),
            enrichment.get("source_credibility", "no_source"),
            enrichment.get("claim_verifiability", "not_applicable"),
            enrichment.get("author_age_range", "unknown"),
            enrichment.get("author_gender_signals", "unknown"),
            enrichment.get("author_socioeconomic", "unknown"),
            enrichment.get("author_education_level", "unknown"),
            enrichment.get("cultural_identity_signals", ["none"]),
            enrichment.get("religious_signals", "none"),
            enrichment.get("geographic_signals", "unknown"),
            enrichment.get("subculture_indicators", ["none"]),
            enrichment.get("emoji_coded_signals", ["none"]),
            enrichment.get("radicalization_stage", "none"),
            json.dumps(enrichment),  # enrichment_raw — full LLM response for search/ETL
        )


async def persist_entities(
    pool: asyncpg.Pool, observation_id: str, entities: list[dict]
) -> None:
    """Persist extracted entities with fuzzy resolution.

    1. Normalize name -> exact match on (entity_type, normalized)
    2. If no exact match, try fuzzy match against existing entities
       of the same type (Levenshtein ratio >= 0.85)
    3. Create entity_mentions linking observation -> entity
    4. Collect entity_ids for co-occurrence edge materialization
    """
    entity_ids: list = []

    async with pool.acquire() as conn:
        for ent in entities:
            name = ent.get("name", "").strip()
            etype = _canonicalize_entity_type(ent.get("type", "unknown"))
            role = ent.get("role", "mentioned").replace("-", "_").replace(" ", "_").lower()
            if not name or len(name) < 2:
                continue
            normalized = _normalize_name(name)
            if not normalized:
                continue

            try:
                # Try exact match first
                row = await conn.fetchrow("""
                    INSERT INTO entities (entity_type, name, normalized)
                    VALUES ($1, $2, $3)
                    ON CONFLICT (entity_type, normalized)
                    DO UPDATE SET mention_count = entities.mention_count + 1,
                                  last_seen_at = NOW()
                    RETURNING entity_id
                """, etype, name, normalized)

                entity_id = row["entity_id"] if row else None

                # If this was a new insert (mention_count = 1), try fuzzy match
                # against existing entities to merge aliases
                if row and await conn.fetchval(
                    "SELECT mention_count FROM entities WHERE entity_id = $1",
                    entity_id,
                ) == 1:
                    # Find similar entities of same type
                    candidates = await conn.fetch("""
                        SELECT entity_id, normalized, mention_count
                        FROM entities
                        WHERE entity_type = $1
                          AND entity_id != $2
                          AND mention_count >= 2
                        ORDER BY mention_count DESC
                        LIMIT 50
                    """, etype, entity_id)

                    best_match = None
                    best_ratio = 0.0
                    for cand in candidates:
                        ratio = _fuzzy_ratio(normalized, cand["normalized"])
                        if ratio > best_ratio:
                            best_ratio = ratio
                            best_match = cand

                    if best_match and best_ratio >= 0.85:
                        # Merge: link this mention to the existing entity,
                        # update aliases, delete the new duplicate
                        existing_id = best_match["entity_id"]
                        await conn.execute("""
                            UPDATE entities
                            SET mention_count = mention_count + 1,
                                last_seen_at = NOW(),
                                aliases = array_append(
                                    CASE WHEN $2 = ANY(aliases) THEN aliases
                                         ELSE COALESCE(aliases, '{}')
                                    END, $2)
                            WHERE entity_id = $1
                        """, existing_id, normalized)
                        await conn.execute(
                            "DELETE FROM entities WHERE entity_id = $1",
                            entity_id,
                        )
                        entity_id = existing_id
                        log.debug("entity_fuzzy_merged",
                                  name=name, merged_to=best_match["normalized"],
                                  ratio=round(best_ratio, 3))

                if entity_id:
                    await conn.execute("""
                        INSERT INTO entity_mentions (observation_id, entity_id, mention_type)
                        VALUES ($1, $2, $3)
                        ON CONFLICT DO NOTHING
                    """, observation_id, entity_id, role)
                    entity_ids.append(entity_id)

            except Exception as exc:
                log.warning("entity_persist_failed", entity=name, error=str(exc))

        # Materialize entity co-occurrence edges for this observation
        if len(entity_ids) >= 2:
            await create_entity_cooccurrence_edges(conn, observation_id, entity_ids)


async def create_entity_cooccurrence_edges(
    conn, observation_id: str, entity_ids: list
) -> None:
    """Materialize entity co-occurrence as edges in the graph.

    When entities A, B, C all appear in the same observation,
    create edges A<->B, A<->C, B<->C with edge_type='entity_cooccurrence'.
    Increment weight on existing edges (repeated co-occurrence = stronger signal).
    """
    from itertools import combinations

    pairs = list(combinations(entity_ids, 2))
    for e1, e2 in pairs:
        # Canonical order to prevent duplicate edges
        src, tgt = (str(e1), str(e2)) if str(e1) < str(e2) else (str(e2), str(e1))
        try:
            await conn.execute("""
                INSERT INTO entity_edges (source_entity_id, target_entity_id, edge_type, weight, first_seen_at, last_seen_at)
                VALUES ($1::uuid, $2::uuid, 'cooccurrence', 1, NOW(), NOW())
                ON CONFLICT (source_entity_id, target_entity_id, edge_type)
                DO UPDATE SET weight = entity_edges.weight + 1,
                              last_seen_at = NOW()
            """, src, tgt)
        except Exception as exc:
            # Table might not exist yet — log and continue
            if "entity_edges" in str(exc) and "does not exist" in str(exc):
                log.debug("entity_edges_table_missing", error=str(exc))
                return  # Don't try remaining pairs
            log.debug("entity_edge_failed", src=src, tgt=tgt, error=str(exc))
