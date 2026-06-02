# SPDX-License-Identifier: AGPL-3.0-only
"""RabbitMQ event publishing for cognitive enrichment."""
from __future__ import annotations

from datetime import datetime, timezone
from typing import Optional

import aio_pika
import structlog

from shared.events import AnalysisReadyMessage, FeatureCompletedEvent
from shared.signing import SigningConfig, sign_payload

log = structlog.get_logger()

# Module-level signing config: workers call sign_payload(_SIGNING, ...)
# instead of building one per call so credentials roll out atomically.
_SIGNING = SigningConfig.from_env()


async def setup_publisher(connection: aio_pika.abc.AbstractRobustConnection) -> tuple[
    aio_pika.abc.AbstractChannel, aio_pika.abc.AbstractExchange
]:
    """Create a publisher channel and declare the completion exchange.

    Returns (channel, exchange).
    """
    channel = await connection.channel()
    exchange = await channel.declare_exchange(
        "analysis.complete", aio_pika.ExchangeType.TOPIC, durable=True
    )
    return channel, exchange


async def publish_completion(
    exchange: aio_pika.abc.AbstractExchange,
    msg: AnalysisReadyMessage,
    success: bool,
    error: Optional[str] = None,
) -> None:
    """Publish a feature-completed event to the analysis exchange."""
    event = FeatureCompletedEvent(
        observation_id=msg.observation_id,
        worker="cognitive",
        platform=msg.platform,
        completed_at=datetime.now(timezone.utc),
        success=success,
        error_message=error,
    )
    routing_key = f"{msg.platform}.cognitive_done"
    body = event.model_dump_json().encode()
    signing_headers = sign_payload(_SIGNING, body)
    await exchange.publish(
        aio_pika.Message(
            body=body,
            content_type="application/json",
            delivery_mode=aio_pika.DeliveryMode.PERSISTENT,
            headers=signing_headers or None,
        ),
        routing_key=routing_key,
    )
