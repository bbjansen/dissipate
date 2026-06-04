import { Logger } from '@nestjs/common';
import { createClient, type RedisClientType } from 'redis';
import { createAdapter } from '@socket.io/redis-adapter';

const logger = new Logger('RedisAdapterFactory');

/** Tracks active pub/sub clients so they can be torn down on module destroy. */
let activePubClient: RedisClientType | null = null;
let activeSubClient: RedisClientType | null = null;

export async function buildRedisAdapter(redisUrl: string) {
  const pubClient = createClient({ url: redisUrl }) as RedisClientType;
  const subClient = pubClient.duplicate() as RedisClientType;

  pubClient.on('error', (err: Error) => {
    logger.error({ event: 'redis_pub_error', err });
  });
  subClient.on('error', (err: Error) => {
    logger.error({ event: 'redis_sub_error', err });
  });

  await Promise.all([pubClient.connect(), subClient.connect()]);

  activePubClient = pubClient;
  activeSubClient = subClient;

  return createAdapter(pubClient, subClient);
}

/**
 * Gracefully disconnect the pub/sub clients created by {@link buildRedisAdapter}.
 * Called from the module's `onModuleDestroy` lifecycle hook.
 */
export async function destroyRedisAdapter(): Promise<void> {
  const tasks: Promise<unknown>[] = [];

  if (activeSubClient) {
    tasks.push(
      activeSubClient
        .quit()
        .catch((err: Error) =>
          logger.error({ event: 'redis_sub_disconnect_error', message: err.message })
        )
    );
    activeSubClient = null;
  }
  if (activePubClient) {
    tasks.push(
      activePubClient
        .quit()
        .catch((err: Error) =>
          logger.error({ event: 'redis_pub_disconnect_error', message: err.message })
        )
    );
    activePubClient = null;
  }

  if (tasks.length > 0) {
    await Promise.all(tasks);
    logger.log({ event: 'redis_adapter_destroyed', message: 'Pub/sub clients disconnected' });
  }
}
