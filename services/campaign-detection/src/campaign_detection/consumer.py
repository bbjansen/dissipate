import aio_pika
from typing import Callable, Awaitable


async def create_consumer(
    amqp_url: str,
    queue_name: str,
    handler: Callable[[aio_pika.IncomingMessage], Awaitable[None]],
) -> aio_pika.abc.AbstractRobustConnection:
    """Bind to ingest.valid — NOT analysis.ready.

    Layer 1 must see all submissions including re-submissions;
    DeduplicationWorker suppresses those on analysis.ready.
    """
    connection = await aio_pika.connect_robust(amqp_url)
    channel = await connection.channel()
    await channel.set_qos(prefetch_count=10)
    queue = await channel.declare_queue(queue_name, durable=True, passive=True)
    await queue.consume(handler)
    return connection
