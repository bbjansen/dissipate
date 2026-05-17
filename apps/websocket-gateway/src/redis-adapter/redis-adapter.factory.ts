import { Logger } from '@nestjs/common';
import { createClient, type RedisClientType } from 'redis';
import { createAdapter } from '@socket.io/redis-adapter';

const logger = new Logger('RedisAdapterFactory');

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
  return createAdapter(pubClient, subClient);
}
