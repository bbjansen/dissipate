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

import aio_pika
import asyncpg
import structlog

from deep_analysis.aggregator import aggregate_account_data, aggregate_campaign_data
from deep_analysis.prompt import build_deep_analysis_prompt

logger = structlog.get_logger()

AMQP_URL = os.environ.get("RABBITMQ_URL", "amqp://guest:guest@localhost:5672")
DATABASE_URL = os.environ.get("DATABASE_URL", "postgresql://dissipate:dissipate_dev@localhost:5432/dissipate_dev")
QUEUE_NAME = "q.deep_analysis"
PREFETCH = int(os.environ.get("PREFETCH_COUNT", "2"))

# LLM config — Tier 2: deep campaign analysis via LLM router
LLM_ROUTER_URL = os.environ.get("LLM_ROUTER_URL", "http://llm-router:3457")
DEEP_MODEL = os.environ.get("DEEP_ANALYSIS_MODEL", "claude-sonnet-4")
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
    def __init__(self, pool: asyncpg.Pool) -> None:
        self.pool = pool
        self._shutdown = asyncio.Event()

    async def handle_message(self, message: aio_pika.IncomingMessage) -> None:
        try:
            body = json.loads(message.body.decode())
            await self._process(body)
            await message.ack()
        except Exception as e:
            logger.error("deep_analysis_failed", error=str(e), redelivered=message.redelivered)
            await message.nack(requeue=not message.redelivered)

    async def _process(self, body: dict) -> None:
        trigger_type = body.get("trigger_type", "unknown")
        entity_id = body.get("entity_id", "")
        campaign_id = body.get("campaign_id")
        platform = body.get("platform", "unknown")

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
    worker = DeepAnalysisWorker(pool)

    connection = await aio_pika.connect_robust(AMQP_URL)
    channel = await connection.channel()
    await channel.set_qos(prefetch_count=PREFETCH)

    # Declare queue (passive=False — create if not exists)
    queue = await channel.declare_queue(QUEUE_NAME, durable=True, passive=True)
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
