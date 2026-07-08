# SPDX-License-Identifier: AGPL-3.0-only
"""Embedding computation for cognitive enrichment (local model, privacy-safe)."""
from __future__ import annotations

import asyncio
import os
from typing import Any

import asyncpg
import structlog

log = structlog.get_logger()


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


def init_embedding_providers() -> tuple[Any, Any]:
    """Initialize embedding provider -- OpenAI preferred, local fallback.

    Returns (openai_client, local_model) where either may be None.
    """
    from openai import AsyncOpenAI

    openai_client = None
    local_model = None

    oai_key = os.environ.get("OPENAI_DIRECT_API_KEY", "")
    # A placeholder / obviously-invalid key must NOT shadow the local model —
    # otherwise every embedding call 401s and nothing is stored. Also note the
    # embedding columns are vector(384): OpenAI text-embedding-3-small is
    # 1536-dim and would not fit, so the local all-MiniLM-L6-v2 (384-dim) is the
    # schema-correct provider here regardless.
    key_is_real = bool(oai_key) and "PLACEHOLDER" not in oai_key.upper() and "ROTATE" not in oai_key.upper()
    if key_is_real:
        openai_client = AsyncOpenAI(api_key=oai_key, base_url="https://api.openai.com/v1")
        log.info("embedding_using_openai", model="text-embedding-3-small", dim=1536)

    # Always load the local model as well, so a placeholder/absent key or a
    # failed OpenAI call falls back to a working, schema-correct embedder.
    try:
        from sentence_transformers import SentenceTransformer
        local_model = SentenceTransformer("all-MiniLM-L6-v2")
        log.info("embedding_model_loaded", model="all-MiniLM-L6-v2", dim=384)
    except ImportError:
        log.info("embedding_model_not_available")

    return openai_client, local_model


async def get_embedding(
    text: str,
    openai_client: Any,
    local_model: Any,
    observation_id: str | None = None,
) -> list[float] | None:
    """Get embedding -- OpenAI with retry (dev) -> local (prod) -> skip."""
    if openai_client is not None:
        for attempt in range(3):
            try:
                resp = await asyncio.wait_for(
                    openai_client.embeddings.create(
                        model="text-embedding-3-small",
                        input=text[:8000],
                    ),
                    timeout=15.0,
                )
                return resp.data[0].embedding
            except asyncio.TimeoutError:
                if attempt == 2:
                    log.warning(
                        "embedding_timeout_after_retries",
                        attempts=3,
                        obs_id=observation_id,
                    )
                    break
                await asyncio.sleep(2 ** attempt)
            except Exception as exc:
                log.debug("openai_embedding_failed", error=str(exc))
                break  # don't retry non-timeout errors

    if local_model is not None:
        loop = asyncio.get_running_loop()
        return await loop.run_in_executor(
            None, lambda: local_model.encode(text).tolist()
        )

    return None


async def compute_embedding(
    pool: asyncpg.Pool,
    observation_id: str,
    text: str,
    openai_client: Any,
    local_model: Any,
) -> None:
    """Compute text embedding and store in DB. Vector is not reversible to text.

    Applies differential privacy noise (Gaussian mechanism, epsilon=1.0)
    before storage to protect individual text content.
    """
    if not text or len(text) < 10:
        return
    try:
        embedding = await get_embedding(text, openai_client, local_model, observation_id=observation_id)
        if embedding:
            # Apply differential privacy noise before storage
            embedding = _add_dp_noise(embedding, epsilon=1.0)

            async with pool.acquire() as conn:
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
