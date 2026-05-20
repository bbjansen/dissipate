"""Relay push messages to browser extensions via the alerts.trigger RabbitMQ exchange."""
from __future__ import annotations

import json

import aio_pika
import aio_pika.abc
import structlog

from push_worker.models import PushMessage

log = structlog.get_logger()


class ExtensionRelay:
    """Publishes extension-targeted push messages to the ``alerts.trigger`` exchange.

    Messages are published with routing key ``push.extension`` so the WebSocket
    gateway can relay them to connected extension clients.
    """

    ROUTING_KEY = "alert.push.extension"

    def __init__(self, channel: aio_pika.abc.AbstractChannel) -> None:
        self._channel = channel
        self._exchange: aio_pika.abc.AbstractExchange | None = None

    async def _ensure_exchange(self) -> aio_pika.abc.AbstractExchange:
        """Lazily fetch and cache the ``alerts.trigger`` exchange."""
        if self._exchange is None:
            self._exchange = await self._channel.get_exchange("alerts.trigger")
        return self._exchange

    async def relay(self, message: PushMessage) -> None:
        """Publish *message* to the extension relay exchange."""
        exchange = await self._ensure_exchange()
        payload = json.dumps(
            {
                "alert_type": message.alert_type,
                "severity": message.severity.value,
                "title": message.title,
                "body": message.body,
                "action_url": message.action_url,
                "entity_id": message.entity_id,
                "user_id": message.user_id,
                "metadata": message.metadata,
            }
        )
        await exchange.publish(
            aio_pika.Message(body=payload.encode(), content_type="application/json"),
            routing_key=self.ROUTING_KEY,
        )
        log.info(
            "extension_relay_sent",
            user_id=message.user_id,
            alert_type=message.alert_type,
        )
