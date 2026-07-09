"""Tier 2 Deep Analysis Worker.

Consumes from q.deep_analysis, aggregates data for high-coordination
accounts or detected campaigns, and produces campaign-level intelligence
using a stronger LLM model.
"""
from __future__ import annotations

import asyncio
import hashlib
import json
import logging
import os
import signal
import time as _time
from collections import OrderedDict
from threading import Lock
from typing import Literal, Optional

import aio_pika
import asyncpg
import structlog
from pydantic import BaseModel, ConfigDict, Field

from deep_analysis.aggregator import aggregate_account_data, aggregate_campaign_data
from deep_analysis.prompt import build_deep_analysis_prompt
from shared.config import get_rabbitmq_url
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

logger = structlog.get_logger()

AMQP_URL = get_rabbitmq_url("deep_analysis")
DATABASE_URL = os.environ.get("DATABASE_URL", "postgresql://dissipate:dissipate_dev@localhost:5432/dissipate_dev")
QUEUE_NAME = "q.deep_analysis"
PREFETCH = int(os.environ.get("PREFETCH_COUNT", "2"))

# LLM config — Tier 2: deep campaign analysis via LLM router
LLM_ROUTER_URL = os.environ.get("LLM_ROUTER_URL", "http://llm-router:3457")
DEEP_MODEL = os.environ.get("DEEP_ANALYSIS_MODEL", "claude-sonnet-4-6")
MAX_TOKENS = 2048
LLM_TIMEOUT_S = float(os.environ.get("DEEP_ANALYSIS_TIMEOUT_S", "120"))

# Retry config
LLM_MAX_RETRIES = 3
LLM_BACKOFF_BASE_S = 5
LLM_BACKOFF_MULTIPLIER = 3  # 5s, 15s, 45s

# Cache config
CACHE_TTL_SECONDS = int(os.environ.get("DEEP_ANALYSIS_CACHE_TTL", str(6 * 3600)))  # 6 hours
CACHE_MAX_SIZE = int(os.environ.get("DEEP_ANALYSIS_CACHE_MAX_SIZE", "256"))


class TTLCache:
    """Thread-safe in-memory LRU cache with TTL expiry."""

    def __init__(self, maxsize: int = 256, ttl: int = 21600) -> None:
        self._maxsize = maxsize
        self._ttl = ttl
        self._cache: OrderedDict[str, tuple[float, object]] = OrderedDict()
        self._lock = Lock()

    def get(self, key: str) -> object | None:
        with self._lock:
            entry = self._cache.get(key)
            if entry is None:
                return None
            ts, value = entry
            if _time.monotonic() - ts > self._ttl:
                del self._cache[key]
                return None
            self._cache.move_to_end(key)
            return value

    def set(self, key: str, value: object) -> None:
        with self._lock:
            if key in self._cache:
                del self._cache[key]
            elif len(self._cache) >= self._maxsize:
                self._cache.popitem(last=False)
            self._cache[key] = (_time.monotonic(), value)


_analysis_cache = TTLCache(maxsize=CACHE_MAX_SIZE, ttl=CACHE_TTL_SECONDS)


# Maximum length for free-text fields embedded in a deep-analysis trigger.
# Prevents prompt-injection blow-ups from exploding LLM token spend.
_MAX_TEXT_FIELD_LEN = 50_000


class DeepAnalysisRequest(BaseModel):
    """Schema for messages published to ``q.deep_analysis``.

    Two valid shapes:

    * ``campaign_detected``  — requires ``campaign_id``.  ``entity_id``
      optional (the campaign aggregates many accounts).
    * ``high_coordination``  — requires ``entity_id`` (the account
      pseudonym whose behaviour triggered the alert).

    All free-text fields are length-bounded; ``extra='forbid'`` rejects
    unknown keys that an attacker might attach to influence prompt
    construction downstream.
    """

    model_config = ConfigDict(extra="forbid", str_max_length=_MAX_TEXT_FIELD_LEN)

    trigger_type: Literal["campaign_detected", "high_coordination"]
    entity_id: str = Field(default="", max_length=128)
    campaign_id: Optional[str] = Field(default=None, max_length=128)
    platform: str = Field(default="unknown", max_length=32)
    trace_id: Optional[str] = Field(default=None, max_length=128)


def _build_cache_key(campaign_id: str | None, observation_ids: list[str]) -> str:
    """Build a cache key from campaign_id and sorted observation IDs."""
    obs_hash = hashlib.sha256("|".join(sorted(observation_ids)).encode()).hexdigest()[:16]
    return f"deep_analysis:{campaign_id or 'none'}:{obs_hash}"


def _is_retriable_error(exc: Exception) -> bool:
    """Determine if an LLM call error is worth retrying.

    Retriable: timeout, rate limit (429), server error (5xx), connection error.
    Non-retriable: auth failure (401), bad request / content policy (400), other client errors.
    """
    import httpx

    # Connection-level failures are always retriable
    if isinstance(exc, (httpx.TimeoutException, httpx.ConnectError, httpx.RemoteProtocolError)):
        return True
    if isinstance(exc, (ConnectionError, OSError)):
        return True

    # Check HTTP status codes embedded in RuntimeError messages
    if isinstance(exc, RuntimeError):
        msg = str(exc)
        if "returned 429" in msg:
            return True
        if any(f"returned {code}" in msg for code in range(500, 600)):
            return True
        if "returned 401" in msg or "returned 400" in msg or "returned 403" in msg:
            return False

    return False


async def call_llm(prompt: str, db_pool=None, campaign_id: str | None = None) -> dict:
    """Call the LLM via the LLM router with retry and metrics tracking.

    Retries up to LLM_MAX_RETRIES times with exponential backoff (5s, 15s, 45s)
    on retriable errors (timeout, 429, 5xx, connection errors).
    """
    import time
    import httpx

    url = f"{LLM_ROUTER_URL.rstrip('/')}/v1/chat/completions"
    body = {
        "messages": [
            {"role": "system", "content": "You are a threat intelligence analyst. Respond only with valid JSON."},
            {"role": "user", "content": prompt},
        ],
        "max_tokens": MAX_TOKENS,
        "temperature": 0.2,
        "response_format": {"type": "json_object"},
        "metadata": {"tier": "full"},
    }

    last_exc: Exception | None = None
    t0_total = time.monotonic()

    for attempt in range(1, LLM_MAX_RETRIES + 1):
        t0 = time.monotonic()
        try:
            async with httpx.AsyncClient(timeout=LLM_TIMEOUT_S) as client:
                resp = await client.post(url, json=body, headers={"Content-Type": "application/json"})
            latency_ms = int((time.monotonic() - t0) * 1000)

            if resp.status_code != 200:
                raise RuntimeError(f"LLM router returned {resp.status_code}: {resp.text[:500]}")

            data = resp.json()
            if "error" in data:
                raise RuntimeError(f"LLM router error: {data['error'].get('message', str(data['error']))}")

            choice = data.get("choices", [{}])[0]
            text = choice.get("message", {}).get("content", "{}")
            usage = data.get("usage", {})
            if text.startswith("```"):
                text = text.split("\n", 1)[1] if "\n" in text else text[3:]
                if text.endswith("```"):
                    text = text[:-3]

            # Log call metrics on success
            if db_pool is not None:
                try:
                    input_t = usage.get("prompt_tokens", 0)
                    output_t = usage.get("completion_tokens", 0)
                    total_latency_ms = int((time.monotonic() - t0_total) * 1000)
                    await db_pool.execute(
                        """INSERT INTO llm_calls
                           (campaign_id, service, tier, provider, model,
                            input_tokens, output_tokens, latency_ms,
                            cache_hit, success, real_cost_usd, imputed_cost_usd)
                           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)""",
                        campaign_id, "deep_analysis", "campaign_analysis",
                        data.get("model", DEEP_MODEL), data.get("model", DEEP_MODEL),
                        input_t, output_t, total_latency_ms,
                        False, True, 0.0, 0.0,
                    )
                except Exception as exc:
                    logger.debug("llm_call_log_failed", error=str(exc))

            if attempt > 1:
                logger.info("llm_call_succeeded_after_retry", attempt=attempt)

            return json.loads(text)

        except Exception as exc:
            last_exc = exc

            if not _is_retriable_error(exc) or attempt == LLM_MAX_RETRIES:
                # Non-retriable or final attempt — log failure and raise
                total_latency_ms = int((time.monotonic() - t0_total) * 1000)
                if db_pool is not None:
                    try:
                        await db_pool.execute(
                            """INSERT INTO llm_calls
                               (campaign_id, service, tier, provider, model,
                                input_tokens, output_tokens, latency_ms,
                                cache_hit, success, error, real_cost_usd, imputed_cost_usd)
                               VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)""",
                            campaign_id, "deep_analysis", "campaign_analysis",
                            DEEP_MODEL, DEEP_MODEL,
                            0, 0, total_latency_ms,
                            False, False, str(exc)[:500], 0.0, 0.0,
                        )
                    except Exception:
                        pass
                raise

            # Retriable — compute backoff and sleep
            delay = LLM_BACKOFF_BASE_S * (LLM_BACKOFF_MULTIPLIER ** (attempt - 1))
            logger.warning(
                "llm_call_retrying",
                attempt=attempt,
                max_attempts=LLM_MAX_RETRIES,
                delay_s=delay,
                error_type=type(exc).__name__,
                error=str(exc)[:200],
            )
            await asyncio.sleep(delay)

    # Should never reach here, but satisfy type checker
    raise last_exc  # type: ignore[misc]


class DeepAnalysisWorker:
    def __init__(
        self,
        pool: asyncpg.Pool,
        channel: aio_pika.abc.AbstractChannel,
        signing_config: SigningConfig,
        replay_cache: Optional[ReplayCache] = None,
    ) -> None:
        self.pool = pool
        self._channel = channel
        self._signing_config = signing_config
        self._replay_cache = replay_cache
        self._shutdown = asyncio.Event()

    async def handle_message(self, message: aio_pika.IncomingMessage) -> None:
        # 1) Verify HMAC signature before touching the payload.  An
        #    unverified message could prompt-inject the LLM call below.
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
            logger.warning(
                "deep_analysis.signature_rejected",
                error=type(exc).__name__,
                detail=str(exc),
                body_hash=body_fingerprint(message.body),
            )
            try:
                await publish_dead_letter(
                    self._channel,
                    source_queue=QUEUE_NAME,
                    body=message.body,
                    reason=f"signing:{type(exc).__name__}",
                )
            except Exception:
                logger.exception("deep_analysis.dlq_publish_failed")
            await message.ack()
            return

        # 2) Schema-validate.  Bad messages go to DLQ — the worker is
        #    NOT a place to silently absorb malformed inbound traffic.
        request = await validate_or_deadletter(
            DeepAnalysisRequest,
            message.body,
            channel=self._channel,
            source_queue=QUEUE_NAME,
        )
        if request is None:
            await message.ack()
            return

        # 3) Process — ack only after success; nack-no-requeue on
        #    failure so RabbitMQ's delivery-limit pushes it to DLQ on
        #    the third attempt rather than spinning forever.
        try:
            await self._process(request)
            await message.ack()
        except Exception as exc:
            logger.error(
                "deep_analysis_failed",
                error=str(exc),
                redelivered=message.redelivered,
            )
            await message.nack(requeue=not message.redelivered)

    async def _process(self, request: DeepAnalysisRequest) -> None:
        trigger_type = request.trigger_type
        entity_id = request.entity_id
        campaign_id = request.campaign_id
        platform = request.platform

        log = logger.bind(
            trigger_type=trigger_type,
            entity_id=entity_id[:16] if entity_id else "",
            campaign_id=campaign_id,
        )
        log.info("deep_analysis_starting")

        # Aggregate data based on trigger type
        if trigger_type == "campaign_detected" and campaign_id:
            context = await aggregate_campaign_data(self.pool, campaign_id)
        elif trigger_type == "high_coordination" and entity_id:
            context = await aggregate_account_data(self.pool, entity_id)
        else:
            log.warning("unknown_trigger_type")
            return

        if context["observation_count"] == 0:
            log.info("no_data_to_analyze")
            return

        # Check cache before calling LLM
        observation_ids = context.get("observation_ids", [])
        cache_key = _build_cache_key(campaign_id, observation_ids)
        cached_result = _analysis_cache.get(cache_key)
        if cached_result is not None:
            log.info("deep_analysis_cache_hit", cache_key=cache_key)
            result = cached_result
        else:
            # Build prompt and call LLM
            prompt = build_deep_analysis_prompt(context)
            result = await call_llm(prompt, db_pool=self.pool, campaign_id=campaign_id)
            _analysis_cache.set(cache_key, result)

        # Store result
        async with self.pool.acquire() as conn:
            await conn.execute("""
                INSERT INTO campaign_analysis (
                    campaign_id, account_id, trigger_type, model_used,
                    narrative_summary, threat_actor_profile,
                    tactics_techniques, target_analysis,
                    recommended_actions, confidence_level,
                    raw_llm_response
                ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
                -- One current analysis per campaign: re-running deep analysis
                -- refreshes the row instead of stacking duplicate narratives
                -- (which the /analysis/recent widget would otherwise surface).
                -- Account-level analyses (campaign_id NULL) fall outside the
                -- partial unique index and continue to insert.
                ON CONFLICT (campaign_id) WHERE campaign_id IS NOT NULL
                DO UPDATE SET
                    trigger_type = EXCLUDED.trigger_type,
                    model_used = EXCLUDED.model_used,
                    narrative_summary = EXCLUDED.narrative_summary,
                    threat_actor_profile = EXCLUDED.threat_actor_profile,
                    tactics_techniques = EXCLUDED.tactics_techniques,
                    target_analysis = EXCLUDED.target_analysis,
                    recommended_actions = EXCLUDED.recommended_actions,
                    confidence_level = EXCLUDED.confidence_level,
                    raw_llm_response = EXCLUDED.raw_llm_response,
                    created_at = now()
            """,
                campaign_id,
                entity_id if trigger_type == "high_coordination" else None,
                trigger_type,
                DEEP_MODEL,
                result.get("narrative_summary", ""),
                json.dumps(result.get("threat_actor_profile", {})),
                result.get("tactics_techniques", []),
                json.dumps(result.get("target_analysis", {})),
                result.get("recommended_actions", []),
                result.get("confidence_level", "low"),
                json.dumps(result),
            )

        log.info(
            "deep_analysis_complete",
            confidence=result.get("confidence_level"),
            tactics=len(result.get("tactics_techniques", [])),
        )

    def request_shutdown(self) -> None:
        self._shutdown.set()


async def main() -> None:
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s [%(name)s] %(message)s")
    structlog.configure(wrapper_class=structlog.make_filtering_bound_logger(logging.INFO))

    logger.info("deep_analysis_worker_starting", model=DEEP_MODEL, queue=QUEUE_NAME)

    pool = await asyncpg.create_pool(DATABASE_URL, min_size=2, max_size=5)

    connection = await aio_pika.connect_robust(AMQP_URL)
    channel = await connection.channel()
    await channel.set_qos(prefetch_count=PREFETCH)

    # Build signing config + optional Redis-backed replay cache so the
    # LLM is never invoked on forged or duplicated triggers.
    signing_config = SigningConfig.from_env()
    replay_cache: Optional[ReplayCache] = None
    redis_url = os.environ.get("REDIS_URL")
    if redis_url:
        try:
            import redis.asyncio as redis_async
            redis_client = redis_async.from_url(redis_url, decode_responses=True)
            replay_cache = ReplayCache(
                redis_client,
                ttl_seconds=signing_config.max_skew_seconds,
            )
            logger.info("deep_analysis.replay_protection_enabled")
        except Exception as exc:
            logger.warning("deep_analysis.replay_cache_init_failed", error=str(exc))

    worker = DeepAnalysisWorker(pool, channel, signing_config, replay_cache)

    # Self-declare for defence in depth — TopologyModule owns the
    # canonical declaration; this idempotent assert lets the worker
    # start cleanly even when topology recovery is in flight.
    queue = await channel.declare_queue(QUEUE_NAME, passive=True)
    await queue.consume(worker.handle_message)

    # Start health check server
    from shared.health import start_health_server
    health_server, _health_task = start_health_server(
        "deep_analysis",
        amqp_check=lambda: connection is not None and not connection.is_closed,
        db_check=lambda: pool is not None and pool.get_size() > 0,
    )

    loop = asyncio.get_running_loop()
    for sig in (signal.SIGINT, signal.SIGTERM):
        loop.add_signal_handler(sig, worker.request_shutdown)

    logger.info("deep_analysis_worker_ready")
    await worker._shutdown.wait()

    await health_server.stop()
    await connection.close()
    await pool.close()
    logger.info("deep_analysis_worker_shutdown")
