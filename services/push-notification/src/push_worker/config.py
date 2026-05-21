"""Environment-based configuration for the push notification worker."""
from __future__ import annotations

import os


class Config:
    """Configuration loaded from environment variables."""

    def __init__(self) -> None:
        self.AMQP_URL: str = os.environ.get(
            "RABBITMQ_URL",
        ) or os.environ.get(
            "AMQP_URL",
            "amqp://dissipate_dev:dissipate_dev@rabbitmq:5672/dissipate",
        )
        self.DATABASE_URL: str = os.environ.get(
            "DATABASE_URL",
            "postgresql://dissipate:dissipate_dev@postgres:5432/dissipate_dev",
        )
        self.VAPID_PRIVATE_KEY: str = os.environ["VAPID_PRIVATE_KEY"]
        self.VAPID_PUBLIC_KEY: str = os.environ["VAPID_PUBLIC_KEY"]
        self.VAPID_CLAIMS_EMAIL: str = os.environ.get(
            "VAPID_CLAIMS_EMAIL",
            "mailto:admin@dissipate.io",
        )
        self.PREFETCH_COUNT: int = int(os.environ.get("PREFETCH_COUNT", "10"))
        self.QUEUE_NAME: str = os.environ.get("QUEUE_NAME", "q.push.deliver")
