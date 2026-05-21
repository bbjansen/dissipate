"""Database operations for push notification subscriptions and delivery logs."""
from __future__ import annotations

import asyncpg
import structlog

log = structlog.get_logger()


class PushDB:
    """asyncpg-based data-access layer for the push notification worker."""

    def __init__(self, pool: asyncpg.Pool) -> None:
        self._pool = pool

    async def get_subscriptions_for_user(self, user_id: str) -> list[dict]:
        """Return all active subscriptions for *user_id*."""
        async with self._pool.acquire() as conn:
            rows = await conn.fetch(
                """
                SELECT id, user_id, endpoint, p256dh, auth, channel,
                       categories, severity_floor, digest_enabled, digest_interval
                FROM user_subscriptions
                WHERE user_id = $1 AND (expires_at IS NULL OR expires_at > NOW())
                """,
                user_id,
            )
            return [dict(r) for r in rows]

    async def remove_subscription(self, endpoint: str) -> None:
        """Delete a subscription by its push *endpoint* (e.g. after a 410 Gone)."""
        async with self._pool.acquire() as conn:
            await conn.execute(
                "DELETE FROM user_subscriptions WHERE endpoint = $1",
                endpoint,
            )
            log.info("subscription_removed", endpoint=endpoint[:40])

    async def log_delivery(
        self,
        user_id: str,
        alert_type: str,
        entity_id: str | None,
        severity: str,
        channel: str,
        status: str,
    ) -> None:
        """Insert a row into the push_notification_log table."""
        async with self._pool.acquire() as conn:
            await conn.execute(
                """
                INSERT INTO push_notification_log
                    (user_id, alert_type, entity_id, severity, channel, status)
                VALUES ($1, $2, $3, $4, $5, $6)
                """,
                user_id,
                alert_type,
                entity_id,
                severity,
                channel,
                status,
            )

    async def log_deliveries_batch(self, deliveries: list[dict]) -> None:
        """Insert multiple delivery log rows in a single round-trip."""
        if not deliveries:
            return
        async with self._pool.acquire() as conn:
            await conn.executemany(
                """
                INSERT INTO push_notification_log
                    (user_id, alert_type, entity_id, severity, channel, status)
                VALUES ($1, $2, $3, $4, $5, $6)
                """,
                [
                    (d["user_id"], d["alert_type"], d["entity_id"],
                     d["severity"], d["channel"], d["status"])
                    for d in deliveries
                ],
            )

    async def update_delivery_status(self, log_id: str, status: str) -> None:
        """Update the status (and optional timestamp column) of a delivery log entry."""
        async with self._pool.acquire() as conn:
            col = (
                "delivered_at"
                if status == "delivered"
                else "clicked_at"
                if status == "clicked"
                else None
            )
            if col:
                await conn.execute(
                    f"UPDATE push_notification_log SET status = $1, {col} = NOW() WHERE id = $2",
                    status,
                    log_id,
                )
            else:
                await conn.execute(
                    "UPDATE push_notification_log SET status = $1 WHERE id = $2",
                    status,
                    log_id,
                )
