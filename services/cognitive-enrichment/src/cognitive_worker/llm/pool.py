# SPDX-License-Identifier: AGPL-3.0-only
"""Provider pool — rotation, circuit breaking, and two-pass enrichment.

Wraps a list of ``LLMProvider`` instances and handles:
- Round-robin rotation across providers per tier (triage / full)
- Circuit breaker: disables a provider after consecutive failures,
  re-probes periodically to detect recovery
- Two-pass enrichment: fast triage first, full enrichment only if interesting
"""
from __future__ import annotations

import asyncio
import json
import time
from dataclasses import dataclass, field

import asyncpg
import structlog

from .provider import LLMProvider, LLMProviderError
from .pricing import LLMResult, calculate_costs
from ..prompt import (
    build_triage_prompt,
    build_prompt,
    ENRICHMENT_JSON_SCHEMA,
    TRIAGE_FIELDS,
    TRIAGE_DEFAULTS,
    TRIAGE_SYSTEM_MSG,
    FULL_SYSTEM_MSG,
    is_triage_interesting,
)

# Build a triage-only schema (subset of full schema, only triage fields)
_TRIAGE_SCHEMA: dict = {
    "type": "object",
    "additionalProperties": False,
    "required": sorted(TRIAGE_FIELDS),
    "properties": {
        k: v for k, v in ENRICHMENT_JSON_SCHEMA["properties"].items()
        if k in TRIAGE_FIELDS
    },
}

log = structlog.get_logger()

CIRCUIT_OPEN_THRESHOLD = 5     # consecutive failures before disabling
CIRCUIT_PROBE_INTERVAL_S = 60  # seconds before retrying a disabled provider


async def _log_llm_call(
    db: asyncpg.Pool | None,
    *,
    observation_id: str | None,
    campaign_id: str | None,
    service: str,
    tier: str,
    provider: str,
    model: str,
    input_tokens: int,
    output_tokens: int,
    latency_ms: int,
    cache_hit: bool,
    success: bool,
    error: str | None,
    real_cost: float,
    imputed_cost: float,
) -> None:
    """Write a row to llm_calls. Fire-and-forget — errors are logged, not raised."""
    if db is None:
        return
    try:
        await db.execute(
            """INSERT INTO llm_calls
               (observation_id, campaign_id, service, tier, provider, model,
                input_tokens, output_tokens, latency_ms, cache_hit,
                success, error, real_cost_usd, imputed_cost_usd)
               VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14)""",
            observation_id, campaign_id, service, tier, provider, model,
            input_tokens, output_tokens, latency_ms, cache_hit,
            success, error, real_cost, imputed_cost,
        )
    except Exception as exc:
        log.debug("llm_call_log_failed", error=str(exc))


async def _log_audit(
    db: asyncpg.Pool | None,
    action: str,
    provider: str,
    details: dict,
) -> None:
    """Write an LLM event to the audit_log table."""
    if db is None:
        return
    try:
        import json as _json
        await db.execute(
            """INSERT INTO audit_log
               (actor_id, actor_role, action, resource_type, resource_id, details)
               VALUES ($1, $2, $3, $4, $5, $6)""",
            "cognitive-worker", "system", action,
            "llm_provider", provider, _json.dumps(details),
        )
    except Exception:
        pass  # best-effort


@dataclass
class _Slot:
    """A provider assigned to a tier with circuit-breaker state."""
    provider: LLMProvider
    tier: str                    # "triage" or "full"
    max_tokens: int
    failures: int = 0
    circuit_open: bool = False
    circuit_opened_at: float = 0.0
    _probing: bool = False       # prevents concurrent probes

    @property
    def name(self) -> str:
        return self.provider.name

    @property
    def is_probe(self) -> bool:
        """True if this slot is currently being used as a circuit-breaker probe."""
        return self._probing

    def is_available(self) -> bool:
        if not self.circuit_open:
            return True
        if self._probing:
            return False  # another call is already probing
        if time.monotonic() - self.circuit_opened_at >= CIRCUIT_PROBE_INTERVAL_S:
            self._probing = True
            return True  # allow one probe
        return False

    def record_success(self) -> None:
        self.failures = 0
        self._probing = False
        if self.circuit_open:
            log.info("circuit_closed", provider=self.name, tier=self.tier)
            self.circuit_open = False

    def record_failure(self) -> None:
        was_probe = self._probing
        self._probing = False
        self.failures += 1
        if not self.circuit_open and self.failures >= CIRCUIT_OPEN_THRESHOLD:
            self.circuit_open = True
            self.circuit_opened_at = time.monotonic()
            log.warning(
                "circuit_opened",
                provider=self.name,
                tier=self.tier,
                failures=self.failures,
            )
        elif was_probe:
            # Reset probe timer so we don't spam probes
            self.circuit_opened_at = time.monotonic()


@dataclass
class ProviderPool:
    """Multi-provider pool with two-pass enrichment and circuit breaking."""

    _triage_slots: list[_Slot] = field(default_factory=list)
    _full_slots: list[_Slot] = field(default_factory=list)
    _triage_idx: int = 0
    _full_idx: int = 0
    _db: asyncpg.Pool | None = None
    _current_observation_id: str | None = None

    def set_db(self, db: asyncpg.Pool) -> None:
        """Set the DB pool for call logging. Called once at worker startup."""
        self._db = db

    @property
    def label(self) -> str:
        triage_names = sorted({s.name for s in self._triage_slots})
        full_names = sorted({s.name for s in self._full_slots})
        return f"Pool(triage=[{', '.join(triage_names)}], full=[{', '.join(full_names)}])"

    @property
    def is_empty(self) -> bool:
        return len(self._triage_slots) == 0 and len(self._full_slots) == 0

    def add(
        self,
        provider: LLMProvider,
        tier: str = "both",
        max_tokens: int = 1024,
    ) -> None:
        if tier in ("triage", "both"):
            self._triage_slots.append(
                _Slot(provider=provider, tier="triage", max_tokens=min(max_tokens, 512))
            )
        if tier in ("full", "both"):
            self._full_slots.append(
                _Slot(provider=provider, tier="full", max_tokens=max_tokens)
            )

    async def enrich(self, text: str, language: str, observation_id: str | None = None) -> dict:
        """Two-pass enrichment: triage first, full only if interesting.

        System messages are static per tier so providers can cache them
        across calls (Claude caches shared prefixes >= 1024 tokens,
        OpenAI caches identical prefixes automatically).
        """
        self._current_observation_id = observation_id
        # Pass 1: Triage — lightweight, cached system prompt
        triage_prompt = build_triage_prompt(text, language)
        triage, triage_model = await self._call_tier(
            self._triage_slots,
            "triage",
            triage_prompt,
            TRIAGE_SYSTEM_MSG,
            TRIAGE_FIELDS,
            json_schema=_TRIAGE_SCHEMA,
        )
        if triage is None:
            raise LLMProviderError("Triage failed — all providers exhausted")

        if not is_triage_interesting(triage):
            result = {**TRIAGE_DEFAULTS}
            result.update(triage)
            result["_model"] = triage_model
            return result

        # Pass 2: Full enrichment — heavy system prompt, cached
        full_prompt = build_prompt(text, language)
        full, full_model = await self._call_tier(
            self._full_slots,
            "full",
            full_prompt,
            FULL_SYSTEM_MSG,
            set(),
            json_schema=ENRICHMENT_JSON_SCHEMA,
        )

        if full is not None:
            result = {**TRIAGE_DEFAULTS}
            result.update(triage)
            result.update(full)
            result["_model"] = full_model
            return result

        # Full failed — return triage with defaults
        log.warning("full_enrichment_failed_using_triage")
        result = {**TRIAGE_DEFAULTS}
        result.update(triage)
        result["_model"] = triage_model + " (triage-only)"
        return result

    async def _call_tier(
        self,
        slots: list[_Slot],
        tier: str,
        prompt: str,
        sys_msg: str,
        required_keys: set[str],
        json_schema: dict | None = None,
    ) -> tuple[dict | None, str]:
        """Try each available slot round-robin, 1 attempt each."""
        if not slots:
            return None, "none"

        start = self._triage_idx if tier == "triage" else self._full_idx
        tried = 0

        for i in range(len(slots)):
            slot = slots[(start + i) % len(slots)]
            if not slot.is_available():
                continue

            tried += 1
            t0 = time.monotonic()
            try:
                llm_result = await slot.provider.complete(
                    messages=[
                        {"role": "system", "content": sys_msg},
                        {"role": "user", "content": prompt},
                    ],
                    max_tokens=slot.max_tokens,
                    temperature=0.1,
                    json_schema=json_schema,
                )
                latency_ms = int((time.monotonic() - t0) * 1000)
                result = _parse_response(llm_result.text, required_keys)
                was_circuit_open = slot.circuit_open
                slot.record_success()
                if was_circuit_open and not slot.circuit_open:
                    asyncio.ensure_future(_log_audit(
                        self._db, "llm.circuit_closed", slot.name,
                        {"tier": tier, "failures_before_recovery": slot.failures},
                    ))

                real, imputed = calculate_costs(
                    slot.name, llm_result.model,
                    llm_result.input_tokens, llm_result.output_tokens,
                )
                # Fire-and-forget DB write
                asyncio.ensure_future(_log_llm_call(
                    self._db,
                    observation_id=self._current_observation_id,
                    campaign_id=None,
                    service="cognitive",
                    tier=tier,
                    provider=slot.name,
                    model=llm_result.model,
                    input_tokens=llm_result.input_tokens,
                    output_tokens=llm_result.output_tokens,
                    latency_ms=latency_ms,
                    cache_hit=False,
                    success=True,
                    error=None,
                    real_cost=real,
                    imputed_cost=imputed,
                ))

                if tier == "triage":
                    self._triage_idx = start + i + 1
                else:
                    self._full_idx = start + i + 1
                return result, slot.name
            except Exception as exc:
                latency_ms = int((time.monotonic() - t0) * 1000)
                was_probe = slot.is_probe
                was_open_before = slot.circuit_open
                slot.record_failure()
                if not was_open_before and slot.circuit_open:
                    asyncio.ensure_future(_log_audit(
                        self._db, "llm.circuit_opened", slot.name,
                        {"tier": tier, "failures": slot.failures, "error": str(exc)[:200]},
                    ))

                asyncio.ensure_future(_log_llm_call(
                    self._db,
                    observation_id=self._current_observation_id,
                    campaign_id=None,
                    service="cognitive",
                    tier=tier,
                    provider=slot.name,
                    model=slot.provider.name.split("/")[-1] if "/" in slot.provider.name else "unknown",
                    input_tokens=0,
                    output_tokens=0,
                    latency_ms=latency_ms,
                    cache_hit=False,
                    success=False,
                    error=str(exc)[:500],
                    real_cost=0,
                    imputed_cost=0,
                ))

                if not was_probe:
                    log.debug(
                        f"{tier}_attempt_failed",
                        provider=slot.name,
                        error=str(exc),
                        failures=slot.failures,
                    )

        if tried == 0:
            log.error(f"{tier}_all_circuits_open", slot_count=len(slots))
            asyncio.ensure_future(_log_audit(
                self._db, "llm.provider_exhausted", "all",
                {"tier": tier, "reason": "all_circuits_open", "slot_count": len(slots)},
            ))
        else:
            log.warning(f"{tier}_all_providers_failed", tried=tried)
            asyncio.ensure_future(_log_audit(
                self._db, "llm.provider_exhausted", "all",
                {"tier": tier, "reason": "all_failed", "tried": tried},
            ))

        # Advance index
        if tier == "triage":
            self._triage_idx = start + len(slots)
        else:
            self._full_idx = start + len(slots)

        return None, "none"

    async def close(self) -> None:
        seen: set[int] = set()
        for slot in self._triage_slots + self._full_slots:
            pid = id(slot.provider)
            if pid not in seen:
                seen.add(pid)
                await slot.provider.close()


def _parse_response(raw: str, required_keys: set[str]) -> dict:
    """Parse JSON from LLM response, stripping markdown fences if present."""
    if raw.startswith("```"):
        lines = raw.split("\n")
        lines = lines[1:]
        if lines and lines[-1].strip() == "```":
            lines = lines[:-1]
        raw = "\n".join(lines)

    try:
        data = json.loads(raw)
    except json.JSONDecodeError as exc:
        raise LLMProviderError(f"Invalid JSON from LLM: {exc}") from exc

    check = required_keys or set(ENRICHMENT_JSON_SCHEMA["required"])
    missing = check - set(data.keys())
    if missing:
        raise LLMProviderError(f"LLM response missing keys: {missing}")

    return data
