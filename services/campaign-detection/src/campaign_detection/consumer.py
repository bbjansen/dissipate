import aio_pika
from typing import Callable, Awaitable


async def create_consumer(
    amqp_url: str,
    queue_name: str,
    handler: Callable[[aio_pika.IncomingMessage], Awaitable[None]],
) -> tuple[aio_pika.abc.AbstractRobustConnection, aio_pika.abc.AbstractChannel]:
    """Bind to ingest.valid — NOT analysis.ready.

    Layer 1 must see all submissions including re-submissions;
    DeduplicationWorker suppresses those on analysis.ready.

    Returns ``(connection, channel)`` so callers can use the same
    channel for dead-letter publishes when validation fails.
    """
    connection = await aio_pika.connect_robust(amqp_url)
    channel = await connection.channel()
    await channel.set_qos(prefetch_count=10)
    # Self-declare for defence in depth — TopologyModule in the
    # analysis-pipeline app owns the canonical declaration; this
    # idempotent assert lets the consumer start cleanly during
    # topology recovery.
    queue = await channel.declare_queue(queue_name, durable=True)
    await queue.consume(handler)
    return connection, channel
