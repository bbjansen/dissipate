# SPDX-License-Identifier: AGPL-3.0-only
"""CognitiveWorker — LLM enrichment pipeline per spec section 2.5 / 5."""
from __future__ import annotations

import asyncio
import json
import os
from typing import Optional

import aio_pika
import asyncpg
import redis.asyncio as redis
import structlog

from shared.config import get_database_url, get_rabbitmq_url
from shared.db import create_pool
from shared.events import AnalysisReadyMessage
from shared.signing import (
    ReplayCache,
    ReplayedMessageError,
    SigningConfig,
    SigningError,
    verify_headers,
)
from shared.validation import (
    body_fingerprint,
    publish_dead_letter,
    validate_or_deadletter,
)

from .cache import assess_confidence, get_cached_enrichment, set_cached_enrichment
from .embedding import compute_embedding, init_embedding_providers
from .similarity_edges import compute_similarity_edges
from .enrichment import enrich_observation
from .events import publish_completion, setup_publisher
from .llm_client import LLMError, configure as configure_llm
from .persistence import (
    fetch_observation,
    persist_entities,
    update_observation,
)
from .rate_limiter import LLMRateLimiter
from .schema import SchemaValidationError, validate_enrichment

log = structlog.get_logger()

BATCH_SIZE = int(os.environ.get("COGNITIVE_BATCH_SIZE", "20"))
BATCH_TIMEOUT_S = float(os.environ.get("COGNITIVE_BATCH_TIMEOUT_S", "5.0"))
REDIS_URL = os.environ.get("REDIS_URL", "redis://localhost:6379")
MIN_TEXT_LENGTH = 5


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

        # Embedding providers
        self._openai_embed_client = None
        self._embedding_model = None

        # Batching state — each entry is the parsed payload alongside
        # the raw IncomingMessage so we can ack/nack accurately after
        # the batch flush succeeds or fails.  Acking before the LLM
        # call risks message loss on worker crashes (security audit
        # finding HIGH-27).
        self._batch: list[tuple[AnalysisReadyMessage, aio_pika.abc.AbstractIncomingMessage]] = []
        self._batch_lock = asyncio.Lock()
        self._flush_task: Optional[asyncio.Task] = None
        self._signing_config: SigningConfig = SigningConfig.from_env()
        self._replay_cache: Optional[ReplayCache] = None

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

        self._redis = redis.from_url(REDIS_URL, decode_responses=True)
        # Replay protection rides on the existing Redis instance — see
        # ReplayCache for details.
        self._replay_cache = ReplayCache(
            self._redis,
            ttl_seconds=self._signing_config.max_skew_seconds,
        )
        configure_llm(os.environ.get("LLM_ROUTER_URL", "http://llm-router:3457"))
        self._rate_limiter = LLMRateLimiter()

        self._connection = await aio_pika.connect_robust(
            get_rabbitmq_url("cognitive"),
        )

        # Consumer channel
        self._channel = await self._connection.channel()
        await self._channel.set_qos(prefetch_count=5)
        # Self-declare for defence in depth — TopologyModule owns the
        # canonical declaration; this idempotent assert lets the worker
        # start cleanly even when topology recovery is in flight.
        queue = await self._channel.declare_queue(
            "q.feature.cognitive", passive=True,
        )
        await queue.consume(self._on_message)

        # Publisher channel + exchange
        self._publish_channel, self._exchange = await setup_publisher(self._connection)

        # Start the periodic batch flush task
        self._flush_task = asyncio.create_task(self._batch_flush_loop())

        # Embedding providers
        self._openai_embed_client, self._embedding_model = init_embedding_providers()

        # Start health check server
        from shared.health import start_health_server
        self._health_server, _health_task = start_health_server(
            "cognitive",
            amqp_check=lambda: self._connection is not None and not self._connection.is_closed,
            db_check=lambda: self._pool is not None and self._pool.get_size() > 0,
            extra_checks={"redis": lambda: self._redis is not None},
        )

        log.info("cognitive_worker_ready")
        await self._shutdown_event.wait()
        await self._shutdown()

    async def _shutdown(self) -> None:
        log.info("cognitive_worker_shutting_down")

        if hasattr(self, "_health_server") and self._health_server:
            await self._health_server.stop()

        if self._flush_task and not self._flush_task.done():
            self._flush_task.cancel()
            try:
                await self._flush_task
            except asyncio.CancelledError:
                pass

        # Flush remaining batch (and ack/nack the underlying deliveries).
        if self._batch:
            await self._flush_batch(list(self._batch))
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
        # 1) Verify signature first.  An attacker who can publish to
        #    q.feature.cognitive could otherwise feed arbitrary text
        #    to the downstream LLM — direct prompt-injection vector.
        try:
            timestamp, nonce = verify_headers(
                self._signing_config,
                message.body,
                dict(message.headers or {}),
            )
            if self._replay_cache is not None and nonce:
                fresh = await self._replay_cache.check_and_record(nonce)
                if not fresh:
                    raise ReplayedMessageError(f"nonce {nonce[:8]}… already seen")
        except SigningError as exc:
            log.warning(
                "cognitive.signature_rejected",
                error=type(exc).__name__,
                detail=str(exc),
                body_hash=body_fingerprint(message.body),
            )
            if self._channel is not None:
                try:
                    await publish_dead_letter(
                        self._channel,
                        source_queue="q.feature.cognitive",
                        body=message.body,
                        reason=f"signing:{type(exc).__name__}",
                    )
                except Exception:
                    log.exception("cognitive.dlq_publish_failed")
            await message.ack()
            return

        # 2) Schema-validate or dead-letter.
        assert self._channel is not None
        msg = await validate_or_deadletter(
            AnalysisReadyMessage,
            message.body,
            channel=self._channel,
            source_queue="q.feature.cognitive",
        )
        if msg is None:
            await message.ack()
            return

        # 3) Stage gate — not for us, ack immediately (no further work).
        if "cognitive" not in msg.analysis_stages:
            await message.ack()
            return

        # 4) Accumulate into the batch and ONLY ack after the batch
        #    processes successfully.  See HIGH-27 in the security audit:
        #    early-ack here previously meant a worker crash mid-batch
        #    silently dropped 1–20 enrichment requests.
        batch_to_process: list[
            tuple[AnalysisReadyMessage, aio_pika.abc.AbstractIncomingMessage]
        ] | None = None
        async with self._batch_lock:
            self._batch.append((msg, message))
            if len(self._batch) >= BATCH_SIZE:
                batch_to_process = list(self._batch)
                self._batch.clear()

        if batch_to_process is not None:
            await self._flush_batch(batch_to_process)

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
            await self._flush_batch(batch)

    # ------------------------------------------------------------------
    # Batch processing
    # ------------------------------------------------------------------

    async def _flush_batch(
        self,
        batch: list[tuple[AnalysisReadyMessage, aio_pika.abc.AbstractIncomingMessage]],
    ) -> None:
        """Process a batch and ack/nack each underlying RabbitMQ delivery.

        ``_process_single`` returns ``True`` on success and ``False`` on
        a handled failure.  Unhandled exceptions surface here so we can
        nack the corresponding message with ``requeue=False`` and let
        the queue's delivery-limit policy push the message to DLQ on
        the next attempt instead of looping forever.
        """
        log.info("processing_batch", size=len(batch))
        results = await asyncio.gather(
            *(self._process_single(msg) for msg, _ in batch),
            return_exceptions=True,
        )
        for (_, raw), outcome in zip(batch, results):
            try:
                if isinstance(outcome, BaseException):
                    log.warning(
                        "cognitive.process_exception",
                        error=type(outcome).__name__,
                        detail=str(outcome)[:200],
                    )
                    # Requeue once on first failure, then DLQ.  Quorum
                    # queue's x-delivery-limit takes care of the cap.
                    await raw.nack(requeue=not raw.redelivered)
                else:
                    await raw.ack()
            except Exception:
                log.exception("cognitive.ack_failed")

    async def _process_batch(
        self,
        batch: list[tuple[AnalysisReadyMessage, aio_pika.abc.AbstractIncomingMessage]],
    ) -> None:
        """Deprecated wrapper retained for tests — delegates to _flush_batch."""
        await self._flush_batch(batch)

    async def _process_single(self, msg: AnalysisReadyMessage) -> None:
        logger = log.bind(
            observation_id=msg.observation_id,
            platform=msg.platform,
            trace_id=msg.trace_id,
        )

        # Step 2: Fetch observation data
        row = await fetch_observation(self._pool, msg.observation_id)
        if row is None:
            log.warning("observation_not_found")
            await publish_completion(self._exchange, msg, success=False, error="observation_not_found")
            return

        # Prefer text from message (in-flight, not persisted in DB for privacy)
        text_excerpt = msg.text_excerpt or row.get("text_excerpt")
        text_hash = row["text_hash"]
        language = msg.language or row.get("language") or "und"

        # Step 3b: Embed EVERY observation up front — before the enrichment trust
        # gate and independent of whether the LLM succeeds. The local model is
        # always available and needs no API key, so similarity / coordination
        # features must never be starved by the enrichment path failing, being
        # rate-limited, or gating the text out. (Previously the embedding was
        # only computed after a successful/cached enrichment, so an LLM outage
        # left the observation with no vector and it dropped out of the network.)
        if text_excerpt:
            clean_embedding = await compute_embedding(
                self._pool, msg.observation_id, text_excerpt,
                self._openai_embed_client, self._embedding_model,
            )
            # Derive semantic coordination edges on the CLEAN vector, before it
            # is discarded. The stored vector is DP-noised (cosine unusable), so
            # co_posts_text edges must be computed here at ingest against an
            # ephemeral cache of recent clean embeddings — never at rest.
            if clean_embedding:
                await compute_similarity_edges(
                    self._pool, self._redis,
                    observation_id=msg.observation_id,
                    platform_author_id=row.get("platform_author_id"),
                    platform=row.get("platform"),
                    observed_at=row.get("observed_at"),
                    embedding=clean_embedding,
                )

        # Step 4: Trust gate — derive length from actual text, not metadata
        actual_length = len(text_excerpt) if text_excerpt else 0
        if text_excerpt is None or actual_length < MIN_TEXT_LENGTH:
            log.info("trust_gate_skipped", reason="text_too_short_or_none",
                     has_msg_text=bool(msg.text_excerpt),
                     has_db_text=bool(row.get("text_excerpt")),
                     actual_length=actual_length)
            await publish_completion(self._exchange, msg, success=True)
            return

        # Step 3: Content-hash dedup cache
        cached = await get_cached_enrichment(self._redis, text_hash, language)
        if cached:
            enrichment = cached
            await update_observation(self._pool, msg.observation_id, enrichment)
            # (Embedding already computed up front in Step 3b, independent of the
            # cache/LLM path.)
            # Persist entities even on cache hit — critical for coordinated
            # campaign detection where many accounts post identical text.
            entities = enrichment.get("extracted_entities", [])
            if entities:
                await persist_entities(self._pool, msg.observation_id, entities)
            await publish_completion(self._exchange, msg, success=True)
            return

        # Step 5-6: Call LLM with sanitized input (rate-limited)
        try:
            async with self._rate_limiter:
                enrichment = await enrich_observation(text_excerpt, language, observation_id=msg.observation_id)
        except LLMError as exc:
            # enrich_observation only raises LLMError when EVERY call failed —
            # i.e. the LLM/router is unavailable (503 / unreachable). This is
            # transient: re-raise so _flush_batch nacks with requeue (retried
            # once, then DLQ) instead of persisting defaults or acking a drop.
            # Do NOT publish a failure completion here — the observation will
            # be retried, not permanently failed.
            log.warning("llm_unavailable_requeue", error=str(exc))
            raise

        # Step 9: Validate against schema
        try:
            enrichment = validate_enrichment(enrichment)
        except SchemaValidationError as exc:
            log.warning("schema_validation_failed", error=str(exc))
            await publish_completion(self._exchange, msg, success=False, error=str(exc))
            return

        # Capture model tag before update_observation pops it
        model_used = enrichment.get("_model", "unknown")

        # Step 10: Update observations
        await update_observation(self._pool, msg.observation_id, enrichment)

        # (Embedding already computed up front in Step 3b, independent of the
        # enrichment outcome.)

        # Step 10c: Extract and persist entities
        entities = enrichment.get("extracted_entities", [])
        if entities:
            await persist_entities(self._pool, msg.observation_id, entities)

        # Step 11: Cache result — only cache complete enrichments to avoid
        # persisting partial results when some LLM providers failed.
        confidence = assess_confidence(enrichment)
        if enrichment.get("_complete", False):
            await set_cached_enrichment(self._redis, text_hash, enrichment, confidence, language)
        else:
            log.info("skip_cache_partial_enrichment", observation_id=msg.observation_id)

        # Step 12: Publish completion
        await publish_completion(self._exchange, msg, success=True)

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
