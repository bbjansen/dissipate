# SPDX-License-Identifier: AGPL-3.0-only
"""CognitiveWorker — LLM enrichment pipeline per spec section 2.5 / 5."""
from __future__ import annotations

import asyncio
import json
import os
from datetime import datetime, timezone
from typing import Optional

import aio_pika
import asyncpg
import redis.asyncio as redis
import structlog

from shared.config import get_database_url, get_rabbitmq_url
from shared.db import create_pool
from shared.events import AnalysisReadyMessage, FeatureCompletedEvent

from .llm_client import complete as llm_complete, LLMError, configure as configure_llm
from .rate_limiter import LLMRateLimiter
from .schema import SchemaValidationError, validate_enrichment

log = structlog.get_logger()

BATCH_SIZE = int(os.environ.get("COGNITIVE_BATCH_SIZE", "20"))
BATCH_TIMEOUT_S = float(os.environ.get("COGNITIVE_BATCH_TIMEOUT_S", "5.0"))
REDIS_URL = os.environ.get("REDIS_URL", "redis://localhost:6379")
CACHE_TTL_DEFAULT = 24 * 3600          # 24 hours
CACHE_TTL_HIGH_CONFIDENCE = 72 * 3600  # 72 hours
TRUST_SCORE_THRESHOLD = 0.1
MIN_TEXT_LENGTH = 10


def _add_dp_noise(embedding: list[float], epsilon: float = 1.0, sensitivity: float = 1.0) -> list[float]:
    """Add calibrated Gaussian noise for differential privacy.

    Uses the Gaussian mechanism: noise ~ N(0, sigma^2) where
    sigma = sensitivity * sqrt(2 * ln(1.25/delta)) / epsilon
    with delta = 1e-5.

    Reference: Dwork & Roth, "The Algorithmic Foundations of Differential Privacy"
    """
    import numpy as np
    delta = 1e-5
    sigma = sensitivity * np.sqrt(2 * np.log(1.25 / delta)) / epsilon
    noise = np.random.normal(0, sigma, len(embedding))
    noised = np.array(embedding) + noise
    # Re-normalize to unit sphere (preserves cosine similarity structure)
    norm = np.linalg.norm(noised)
    if norm > 0:
        noised = noised / norm
    return noised.tolist()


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

# --------------------------------------------------------------------------
# Columns that need to exist in the observations table
# --------------------------------------------------------------------------
_ENRICHMENT_COLUMNS = [
    # Narrative (new hierarchical)
    ("narrative_domain", "text"),
    ("narrative_topic", "text"),
    # Core (existing)
    ("narrative_category", "text"),  # kept for migration — old data
    ("emotional_valence", "text"),
    ("tone_labels", "text[]"),
    ("authenticity_signals", "text[]"),
    ("key_claims", "text[]"),
    ("llm_enriched_at", "timestamptz"),
    ("llm_provider", "text"),
    # Manipulation
    ("manipulation_tactics", "text[]"),
    ("scam_indicators", "text[]"),
    ("urgency_level", "text"),
    # Criminal (new)
    ("criminal_indicators", "text[]"),
    ("criminal_severity", "text"),
    ("exploitation_vectors", "text[]"),
    # Covert (new)
    ("covert_communication", "text[]"),
    ("covert_confidence", "text"),
    # Threat
    ("threat_level", "text"),
    ("harm_type", "text[]"),
    # Content (new)
    ("content_format", "text"),
    ("media_manipulation", "text[]"),
    ("virality_indicators", "text[]"),
    # Language
    ("language_quality", "text"),
    ("linguistic_markers", "text[]"),
    # Targeting
    ("narrative_sub", "text"),  # kept for migration — old data
    ("target_demographic", "text"),
    ("call_to_action", "text"),
    ("target_vulnerability", "text[]"),
    # Actor
    ("threat_actor_type", "text"),
    ("actor_sophistication", "text"),
    ("actor_motivation", "text[]"),
    ("actor_resources", "text"),
    # Campaign (new)
    ("temporal_pattern", "text"),
    ("campaign_lifecycle", "text"),
    ("influence_mechanism", "text[]"),
    # OpSec (new)
    ("opsec_level", "text"),
    ("evasion_tactics", "text[]"),
    # Coordination
    ("coordination_hints", "text[]"),
    # Credibility
    ("source_credibility", "text"),
    ("claim_verifiability", "text"),
    # Demographics
    ("author_age_range", "text"),
    ("author_gender_signals", "text"),
    ("author_socioeconomic", "text"),
    ("author_education_level", "text"),
    ("cultural_identity_signals", "text[]"),
    ("religious_signals", "text"),
    ("geographic_signals", "text"),
    # Subculture
    ("subculture_indicators", "text[]"),
    ("emoji_coded_signals", "text[]"),
    ("radicalization_stage", "text"),
    # Raw LLM response — preserves all signal including non-enum values
    ("enrichment_raw", "jsonb"),
]


async def _ensure_enrichment_columns(pool: asyncpg.Pool) -> None:
    """Add LLM enrichment columns to observations if they don't exist."""
    async with pool.acquire() as conn:
        for col_name, col_type in _ENRICHMENT_COLUMNS:
            await conn.execute(
                f"""
                DO $$
                BEGIN
                    IF NOT EXISTS (
                        SELECT 1 FROM information_schema.columns
                        WHERE table_name = 'observations'
                          AND column_name = '{col_name}'
                    ) THEN
                        ALTER TABLE observations ADD COLUMN {col_name} {col_type};
                    END IF;
                END $$;
                """
            )
    log.info("enrichment_columns_ensured")

    # Ensure entity_edges table for co-occurrence graph materialization
    async with pool.acquire() as conn:
        await conn.execute("""
            CREATE TABLE IF NOT EXISTS entity_edges (
                source_entity_id UUID NOT NULL REFERENCES entities(entity_id) ON DELETE CASCADE,
                target_entity_id UUID NOT NULL REFERENCES entities(entity_id) ON DELETE CASCADE,
                edge_type TEXT NOT NULL DEFAULT 'cooccurrence',
                weight INTEGER NOT NULL DEFAULT 1,
                first_seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
                last_seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
                PRIMARY KEY (source_entity_id, target_entity_id, edge_type)
            );
            CREATE INDEX IF NOT EXISTS idx_entity_edges_source ON entity_edges(source_entity_id);
            CREATE INDEX IF NOT EXISTS idx_entity_edges_target ON entity_edges(target_entity_id);
        """)
    log.info("entity_edges_table_ensured")


class CognitiveWorker:
    """Batched LLM enrichment worker.

    Accumulates messages up to ``BATCH_SIZE`` or ``BATCH_TIMEOUT_S``,
    then processes them in parallel through the configured LLM provider.
    """

    def __init__(self) -> None:
        self._pool: Optional[asyncpg.Pool] = None
        self._connection: Optional[aio_pika.abc.AbstractRobustConnection] = None
        self._channel: Optional[aio_pika.abc.AbstractChannel] = None
        self._publish_channel: Optional[aio_pika.abc.AbstractChannel] = None
        self._exchange: Optional[aio_pika.abc.AbstractExchange] = None
        self._redis: Optional[redis.Redis] = None
        self._shutdown_event = asyncio.Event()
        self._rate_limiter: Optional[LLMRateLimiter] = None

        # Batching state
        self._batch: list[AnalysisReadyMessage] = []
        self._batch_lock = asyncio.Lock()
        self._flush_task: Optional[asyncio.Task] = None

    # ------------------------------------------------------------------
    # Lifecycle
    # ------------------------------------------------------------------

    async def start(self) -> None:
        import signal

        structlog.configure(
            processors=[
                structlog.contextvars.merge_contextvars,
                structlog.processors.add_log_level,
                structlog.processors.TimeStamper(fmt="iso"),
                structlog.dev.ConsoleRenderer(),
            ],
            wrapper_class=structlog.make_filtering_bound_logger(0),
        )

        loop = asyncio.get_running_loop()
        for sig in (signal.SIGTERM, signal.SIGINT):
            loop.add_signal_handler(sig, self._shutdown_event.set)

        log.info("cognitive_worker_starting")

        self._pool = await create_pool(get_database_url(), min_size=2, max_size=10)
        await _ensure_enrichment_columns(self._pool)

        self._redis = redis.from_url(REDIS_URL, decode_responses=True)
        configure_llm(os.environ.get("LLM_ROUTER_URL", "http://llm-router:3457"))
        self._rate_limiter = LLMRateLimiter()

        self._connection = await aio_pika.connect_robust(get_rabbitmq_url())

        # Consumer channel
        self._channel = await self._connection.channel()
        await self._channel.set_qos(prefetch_count=5)
        queue = await self._channel.declare_queue(
            "q.feature.cognitive", durable=True, passive=True
        )
        await queue.consume(self._on_message)

        # Publisher channel
        self._publish_channel = await self._connection.channel()
        self._exchange = await self._publish_channel.declare_exchange(
            "analysis.complete", aio_pika.ExchangeType.TOPIC, durable=True
        )

        # Start the periodic batch flush task
        self._flush_task = asyncio.create_task(self._batch_flush_loop())

        self._init_local_embedding_model()
        log.info("cognitive_worker_ready")
        await self._shutdown_event.wait()
        await self._shutdown()

    async def _shutdown(self) -> None:
        log.info("cognitive_worker_shutting_down")

        if self._flush_task and not self._flush_task.done():
            self._flush_task.cancel()
            try:
                await self._flush_task
            except asyncio.CancelledError:
                pass

        # Flush remaining batch
        if self._batch:
            await self._process_batch(list(self._batch))
            self._batch.clear()

        if self._redis:
            await self._redis.aclose()
        if self._connection and not self._connection.is_closed:
            await self._connection.close()
        if self._pool:
            await self._pool.close()

        log.info("cognitive_worker_shutdown_complete")

    # ------------------------------------------------------------------
    # Message ingestion + batching
    # ------------------------------------------------------------------

    async def _on_message(self, message: aio_pika.IncomingMessage) -> None:
        async with message.process(requeue=True):
            try:
                msg = AnalysisReadyMessage.model_validate_json(message.body)
            except Exception:
                log.warning("invalid_message", body=message.body[:200])
                return

            if "cognitive" not in msg.analysis_stages:
                return

            batch_to_process: list[AnalysisReadyMessage] | None = None
            async with self._batch_lock:
                self._batch.append(msg)
                if len(self._batch) >= BATCH_SIZE:
                    batch_to_process = list(self._batch)
                    self._batch.clear()

            if batch_to_process is not None:
                await self._process_batch(batch_to_process)

    async def _batch_flush_loop(self) -> None:
        """Periodically flush the batch on timeout."""
        while not self._shutdown_event.is_set():
            await asyncio.sleep(BATCH_TIMEOUT_S)
            async with self._batch_lock:
                if self._batch:
                    batch = list(self._batch)
                    self._batch.clear()
                else:
                    continue
            await self._process_batch(batch)

    # ------------------------------------------------------------------
    # Batch processing
    # ------------------------------------------------------------------

    async def _process_batch(self, batch: list[AnalysisReadyMessage]) -> None:
        log.info("processing_batch", size=len(batch))
        tasks = [self._process_single(msg) for msg in batch]
        await asyncio.gather(*tasks, return_exceptions=True)

    async def _process_single(self, msg: AnalysisReadyMessage) -> None:
        logger = log.bind(
            observation_id=msg.observation_id,
            platform=msg.platform,
            trace_id=msg.trace_id,
        )

        # Step 2: Fetch observation data
        row = await self._fetch_observation(msg.observation_id)
        if row is None:
            log.warning("observation_not_found")
            await self._publish_completion(msg, success=False, error="observation_not_found")
            return

        # Prefer text from message (in-flight, not persisted in DB for privacy)
        text_excerpt = msg.text_excerpt or row.get("text_excerpt")
        text_hash = row["text_hash"]
        language = msg.language or row.get("language") or "und"

        # Step 4: Trust gate — derive length from actual text, not metadata
        actual_length = len(text_excerpt) if text_excerpt else 0
        if text_excerpt is None or actual_length < MIN_TEXT_LENGTH:
            log.info("trust_gate_skipped", reason="text_too_short_or_none",
                     has_msg_text=bool(msg.text_excerpt),
                     has_db_text=bool(row.get("text_excerpt")),
                     actual_length=actual_length)
            await self._publish_completion(msg, success=True)
            return

        # Step 3: Content-hash dedup cache
        cache_key = f"llm_enrich:v2:{text_hash}"
        cached = await self._redis.get(cache_key)
        if cached:
            log.info("cache_hit", text_hash=text_hash)
            enrichment = json.loads(cached)
            await self._update_observation(msg.observation_id, enrichment)
            # Persist entities even on cache hit — critical for coordinated
            # campaign detection where many accounts post identical text.
            entities = enrichment.get("extracted_entities", [])
            if entities:
                await self._persist_entities(msg.observation_id, entities)
            await self._publish_completion(msg, success=True)
            return

        # Step 5-6: Call LLM with sanitized input (rate-limited)
        try:
            async with self._rate_limiter:
                enrichment = await self._enrich_observation(text_excerpt, language, observation_id=msg.observation_id)
        except LLMError as exc:
            log.warning("llm_call_failed", error=str(exc))
            await self._publish_completion(msg, success=False, error=str(exc))
            return

        # Step 9: Validate against schema
        try:
            enrichment = validate_enrichment(enrichment)
        except SchemaValidationError as exc:
            log.warning("schema_validation_failed", error=str(exc))
            await self._publish_completion(msg, success=False, error=str(exc))
            return

        # Capture model tag before _update_observation pops it
        model_used = enrichment.get("_model", "unknown")

        # Step 10: Update observations
        await self._update_observation(msg.observation_id, enrichment)

        # Step 10b: Compute and store text embedding (privacy-safe vector, not reversible)
        await self._compute_embedding(msg.observation_id, text_excerpt)

        # Step 10c: Extract and persist entities
        entities = enrichment.get("extracted_entities", [])
        if entities:
            await self._persist_entities(msg.observation_id, entities)

        # Step 11: Cache result
        confidence = self._assess_confidence(enrichment)
        ttl = CACHE_TTL_HIGH_CONFIDENCE if confidence >= 0.8 else CACHE_TTL_DEFAULT
        await self._redis.setex(cache_key, ttl, json.dumps(enrichment))

        # Step 12: Publish completion
        await self._publish_completion(msg, success=True)
        # Rich logging — show what we found
        cat = enrichment.get("narrative_category", "other")
        tactics = enrichment.get("manipulation_tactics", ["none"])
        actor = enrichment.get("threat_actor_type", "none")
        threat = enrichment.get("threat_level", "none")
        geo = enrichment.get("geographic_signals", "unknown")
        subculture = enrichment.get("subculture_indicators", ["none"])
        entities = enrichment.get("extracted_entities", [])
        entity_names = [e.get("name", "?") for e in entities[:3]] if entities else []
        claims = enrichment.get("key_claims", [])

        is_interesting = cat != "other" or tactics != ["none"] or actor != "none"

        if is_interesting:
            log.info("enrichment_finding",
                     model=model_used,
                     category=cat,
                     tactics=tactics,
                     actor=actor,
                     threat=threat,
                     geo=geo,
                     subculture=subculture,
                     entities=entity_names,
                     claims=claims[:1] if claims else [],
                     confidence=f"{confidence:.2f}")
        else:
            log.info("enrichment_complete",
                     model=model_used,
                     category=cat,
                     confidence=f"{confidence:.2f}")

    # ------------------------------------------------------------------
    # Two-pass LLM enrichment
    # ------------------------------------------------------------------

    async def _enrich_observation(self, text: str, language: str, observation_id: str | None = None) -> dict:
        """Two-pass enrichment via LLM router."""
        from .prompt import (
            build_triage_prompt, build_prompt,
            TRIAGE_SYSTEM_MSG, FULL_SYSTEM_MSG,
            ENRICHMENT_JSON_SCHEMA, TRIAGE_FIELDS, TRIAGE_DEFAULTS,
            is_triage_interesting,
        )

        # Build triage schema (subset)
        triage_schema = {
            "type": "object",
            "additionalProperties": False,
            "required": sorted(TRIAGE_FIELDS),
            "properties": {
                k: v for k, v in ENRICHMENT_JSON_SCHEMA["properties"].items()
                if k in TRIAGE_FIELDS
            },
        }

        # Pass 1: Triage
        triage_prompt = build_triage_prompt(text, language)
        try:
            triage_result = await llm_complete(
                messages=[
                    {"role": "system", "content": TRIAGE_SYSTEM_MSG},
                    {"role": "user", "content": triage_prompt},
                ],
                max_tokens=512,
                json_schema=triage_schema,
                tier="triage",
                observation_id=observation_id,
            )
        except LLMError as exc:
            raise LLMError(f"Triage failed: {exc}") from exc

        triage = json.loads(triage_result.text)

        if not is_triage_interesting(triage):
            result = {**TRIAGE_DEFAULTS}
            result.update(triage)
            result["_model"] = triage_result.model
            return result

        # Pass 2: Full enrichment
        full_prompt = build_prompt(text, language)
        try:
            full_result = await llm_complete(
                messages=[
                    {"role": "system", "content": FULL_SYSTEM_MSG},
                    {"role": "user", "content": full_prompt},
                ],
                max_tokens=2048,
                json_schema=ENRICHMENT_JSON_SCHEMA,
                tier="full",
                observation_id=observation_id,
            )
        except LLMError:
            # Full failed — return triage with defaults
            log.warning("full_enrichment_failed_using_triage")
            result = {**TRIAGE_DEFAULTS}
            result.update(triage)
            result["_model"] = triage_result.model + " (triage-only)"
            return result

        full = json.loads(full_result.text)
        result = {**TRIAGE_DEFAULTS}
        result.update(triage)
        result.update(full)
        result["_model"] = full_result.model
        return result

    # ------------------------------------------------------------------
    # Database operations
    # ------------------------------------------------------------------

    async def _fetch_observation(self, observation_id: str) -> Optional[dict]:
        async with self._pool.acquire() as conn:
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

    async def _update_observation(
        self, observation_id: str, enrichment: dict
    ) -> None:
        async with self._pool.acquire() as conn:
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

    # ------------------------------------------------------------------
    # Entity persistence
    # ------------------------------------------------------------------
    # Embedding computation (local model, privacy-safe)
    # ------------------------------------------------------------------

    async def _compute_embedding(self, observation_id: str, text: str) -> None:
        """Compute text embedding locally and store in DB. Vector is not reversible to text.

        Applies differential privacy noise (Gaussian mechanism, epsilon=1.0)
        before storage to protect individual text content.
        """
        if not text or len(text) < 10:
            return
        try:
            embedding = await self._get_embedding(text, observation_id=observation_id)
            if embedding:
                # Apply differential privacy noise before storage
                embedding = _add_dp_noise(embedding, epsilon=1.0)

                async with self._pool.acquire() as conn:
                    await conn.execute(
                        "UPDATE observations SET embedding = $1 WHERE observation_id = $2",
                        str(embedding),  # pgvector accepts string format '[0.1, 0.2, ...]'
                        observation_id,
                    )

                    # Set DP metadata columns if they exist
                    try:
                        await conn.execute(
                            """UPDATE observations
                               SET dp_epsilon = $1, dp_mechanism = $2
                               WHERE observation_id = $3""",
                            1.0, "gaussian", observation_id,
                        )
                    except Exception:
                        pass  # columns may not exist yet
        except Exception as exc:
            log.warning("embedding_failed", error=str(exc))

    async def _get_embedding(self, text: str, observation_id: str | None = None) -> list[float] | None:
        """Get embedding — OpenAI with retry (dev) → local (prod) → skip."""
        if self._openai_embed_client is not None:
            for attempt in range(2):
                try:
                    resp = await asyncio.wait_for(
                        self._openai_embed_client.embeddings.create(
                            model="text-embedding-3-small",
                            input=text[:8000],
                        ),
                        timeout=15.0,
                    )
                    return resp.data[0].embedding
                except asyncio.TimeoutError:
                    if attempt == 0:
                        continue  # retry once on timeout
                    log.debug("openai_embedding_timeout")
                except Exception as exc:
                    log.debug("openai_embedding_failed", error=str(exc))
                    break  # don't retry non-timeout errors

        if self._embedding_model is not None:
            loop = asyncio.get_running_loop()
            return await loop.run_in_executor(
                None, lambda: self._embedding_model.encode(text).tolist()
            )

        return None

    def _init_local_embedding_model(self) -> None:
        """Initialize embedding provider — OpenAI preferred, local fallback."""
        from openai import AsyncOpenAI

        self._openai_embed_client = None
        oai_key = os.environ.get("OPENAI_DIRECT_API_KEY", "")
        if oai_key:
            self._openai_embed_client = AsyncOpenAI(api_key=oai_key, base_url="https://api.openai.com/v1")
            self._embedding_model = None
            log.info("embedding_using_openai", model="text-embedding-3-small", dim=1536)
            return

        try:
            from sentence_transformers import SentenceTransformer
            self._embedding_model = SentenceTransformer("all-MiniLM-L6-v2")
            log.info("embedding_model_loaded", model="all-MiniLM-L6-v2", dim=384)
        except ImportError:
            self._embedding_model = None
            log.info("embedding_model_not_available")

    # ------------------------------------------------------------------

    async def _persist_entities(
        self, observation_id: str, entities: list[dict]
    ) -> None:
        """Persist extracted entities with fuzzy resolution.

        1. Normalize name → exact match on (entity_type, normalized)
        2. If no exact match, try fuzzy match against existing entities
           of the same type (Levenshtein ratio >= 0.85)
        3. Create entity_mentions linking observation → entity
        4. Collect entity_ids for co-occurrence edge materialization
        """
        entity_ids: list = []

        async with self._pool.acquire() as conn:
            for ent in entities:
                name = ent.get("name", "").strip()
                etype = ent.get("type", "unknown").replace("-", "_").replace(" ", "_").lower()
                role = ent.get("role", "mentioned").replace("-", "_").replace(" ", "_").lower()
                if not name or len(name) < 2:
                    continue
                normalized = name.lower().strip()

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
                await self._create_entity_cooccurrence_edges(conn, observation_id, entity_ids)

    async def _create_entity_cooccurrence_edges(
        self, conn, observation_id: str, entity_ids: list
    ) -> None:
        """Materialize entity co-occurrence as edges in the graph.

        When entities A, B, C all appear in the same observation,
        create edges A↔B, A↔C, B↔C with edge_type='entity_cooccurrence'.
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

    # ------------------------------------------------------------------
    # Completion publishing
    # ------------------------------------------------------------------

    async def _publish_completion(
        self,
        msg: AnalysisReadyMessage,
        success: bool,
        error: Optional[str] = None,
    ) -> None:
        event = FeatureCompletedEvent(
            observation_id=msg.observation_id,
            worker="cognitive",
            platform=msg.platform,
            completed_at=datetime.now(timezone.utc),
            success=success,
            error_message=error,
        )
        routing_key = f"{msg.platform}.cognitive_done"
        await self._exchange.publish(
            aio_pika.Message(
                body=event.model_dump_json().encode(),
                content_type="application/json",
                delivery_mode=aio_pika.DeliveryMode.PERSISTENT,
            ),
            routing_key=routing_key,
        )

    # ------------------------------------------------------------------
    # Confidence assessment
    # ------------------------------------------------------------------

    @staticmethod
    def _assess_confidence(enrichment: dict) -> float:
        """Heuristic confidence score based on enrichment completeness.

        Returns a float 0.0-1.0 indicating how confident we are in the
        enrichment result. Used to determine cache TTL.
        """
        score = 0.0
        # Core fields
        if enrichment.get("narrative_domain") != "other":
            score += 0.1
        if enrichment.get("cc_sentiment") != "mixed":
            score += 0.05
        if enrichment.get("key_claims"):
            score += 0.1
        if enrichment.get("cc_who"):
            score += 0.05
        if enrichment.get("cc_what"):
            score += 0.05
        if enrichment.get("authenticity_signals"):
            score += 0.1
        tones = enrichment.get("tone_labels", [])
        if tones and tones != ["informational"]:
            score += 0.05
        # Manipulation & Scam — high CIB weight
        tactics = enrichment.get("manipulation_tactics", ["none"])
        if tactics != ["none"]:
            score += 0.15
        scams = enrichment.get("scam_indicators", ["none"])
        if scams != ["none"]:
            score += 0.1
        # Threat & Harm
        if enrichment.get("threat_level", "none") != "none":
            score += 0.05
        # Language fingerprinting
        if enrichment.get("language_quality") in ("machine_translated", "template", "garbled"):
            score += 0.1
        # Coordination signals from text — strong CIB indicator
        hints = enrichment.get("coordination_hints", ["none"])
        if hints != ["none"]:
            score += 0.15
        # Actor type identified
        if enrichment.get("threat_actor_type", "none") not in ("none", "unknown"):
            score += 0.1
        return min(score, 1.0)
