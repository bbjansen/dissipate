# SPDX-License-Identifier: AGPL-3.0-only
"""Simple HTTP client for the LLM Router service.

The worker is LLM-agnostic — all provider routing, schema enforcement,
and retry logic is handled by the router.
"""
from __future__ import annotations

import json
import time
from dataclasses import dataclass

import httpx
import structlog

log = structlog.get_logger()

LLM_ROUTER_URL = None  # Set at startup


@dataclass
class LLMResult:
    """Result from an LLM call via the router."""
    text: str
    input_tokens: int
    output_tokens: int
    model: str
    latency_ms: int


class LLMError(Exception):
    """Raised when the LLM router returns an error."""


async def complete(
    messages: list[dict],
    *,
    max_tokens: int = 1024,
    temperature: float = 0.1,
    json_schema: dict | None = None,
    tier: str = "full",
    observation_id: str | None = None,
) -> LLMResult:
    """Send a completion request to the LLM router.

    Args:
        messages: Chat messages (system + user)
        max_tokens: Maximum tokens in response
        temperature: Sampling temperature
        json_schema: If provided, router enforces this schema
        tier: "triage" or "full" — router picks model based on this
        observation_id: For logging/tracing

    Returns:
        LLMResult with the response text and usage stats

    Raises:
        LLMError if the router returns an error or is unreachable
    """
    if not LLM_ROUTER_URL:
        raise LLMError("LLM_ROUTER_URL not configured")

    body: dict = {
        "messages": messages,
        "max_tokens": max_tokens,
        "temperature": temperature,
        "metadata": {
            "tier": tier,
            "observation_id": observation_id,
        },
    }

    if json_schema:
        body["response_format"] = {
            "type": "json_schema",
            "json_schema": {
                "name": "enrichment",
                "strict": True,
                "schema": json_schema,
            },
        }
    else:
        body["response_format"] = {"type": "json_object"}

    t0 = time.monotonic()
    async with httpx.AsyncClient(timeout=120.0) as client:
        try:
            resp = await client.post(
                f"{LLM_ROUTER_URL}/v1/chat/completions",
                json=body,
                headers={"Content-Type": "application/json"},
            )
        except httpx.HTTPError as exc:
            raise LLMError(f"Router unreachable: {exc}") from exc

    latency_ms = int((time.monotonic() - t0) * 1000)

    if resp.status_code != 200:
        error_body = resp.text[:500]
        raise LLMError(f"Router returned {resp.status_code}: {error_body}")

    data = resp.json()

    # Check for error response
    if "error" in data:
        raise LLMError(f"Router error: {data['error'].get('message', str(data['error']))}")

    # Extract result
    choice = data.get("choices", [{}])[0]
    content = choice.get("message", {}).get("content", "")
    usage = data.get("usage", {})

    return LLMResult(
        text=content,
        input_tokens=usage.get("prompt_tokens", 0),
        output_tokens=usage.get("completion_tokens", 0),
        model=data.get("model", "unknown"),
        latency_ms=latency_ms,
    )


def configure(router_url: str) -> None:
    """Set the router URL. Called once at startup."""
    global LLM_ROUTER_URL
    LLM_ROUTER_URL = router_url.rstrip("/")
    log.info("llm_client_configured", router_url=LLM_ROUTER_URL)
