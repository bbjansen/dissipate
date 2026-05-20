"""Push notification worker — consumes messages from RabbitMQ and delivers web push."""
from __future__ import annotations

import structlog

log = structlog.get_logger()


async def main() -> None:
    """Worker entry point — implemented in a later task."""
    log.info("push_worker_starting")
    raise NotImplementedError("Worker consume loop will be implemented in a subsequent task.")
