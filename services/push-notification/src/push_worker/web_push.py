"""Web Push delivery via the pywebpush library."""
from __future__ import annotations

import asyncio
import json

import structlog
from pywebpush import webpush, WebPushException

from push_worker.config import Config
from push_worker.models import PushMessage, WebPushSubscription

log = structlog.get_logger()


class WebPushDelivery:
    """Sends Web Push notifications using VAPID credentials."""

    def __init__(self, config: Config) -> None:
        self._vapid_private_key = config.VAPID_PRIVATE_KEY
        self._vapid_claims = {"sub": config.VAPID_CLAIMS_EMAIL}

    async def deliver(
        self, subscription: WebPushSubscription, message: PushMessage
    ) -> bool:
        """Deliver a push notification.

        Returns True if delivered, False if the subscription is stale (410 Gone).
        Raises on other failures so the caller can decide on retry strategy.
        """
        payload = json.dumps(
            {
                "title": message.title,
                "body": message.body,
                "action_url": message.action_url,
                "alert_type": message.alert_type,
                "severity": message.severity.value,
            }
        )

        subscription_info = {
            "endpoint": subscription.endpoint,
            "keys": {
                "p256dh": subscription.p256dh,
                "auth": subscription.auth,
            },
        }

        try:
            await asyncio.to_thread(
                webpush,
                subscription_info=subscription_info,
                data=payload,
                vapid_private_key=self._vapid_private_key,
                vapid_claims=self._vapid_claims,
            )
            log.info(
                "web_push_delivered",
                user_id=subscription.user_id,
                alert_type=message.alert_type,
            )
            return True
        except WebPushException as exc:
            if exc.response and exc.response.status_code == 410:
                log.info(
                    "web_push_subscription_gone",
                    user_id=subscription.user_id,
                    endpoint=subscription.endpoint[:40],
                )
                return False
            log.warning(
                "web_push_failed",
                user_id=subscription.user_id,
                error=str(exc),
                status=getattr(exc.response, "status_code", None),
            )
            raise
