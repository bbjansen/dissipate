import { createClient, type RedisClientType } from 'redis';
import { createAdapter } from '@socket.io/redis-adapter';

export async function buildRedisAdapter(redisUrl: string) {
  const pubClient = createClient({ url: redisUrl }) as RedisClientType;
  const subClient = pubClient.duplicate() as RedisClientType;

  pubClient.on('error', (err: Error) => {
    console.error({ event: 'redis_pub_error', message: err.message });
  });
  subClient.on('error', (err: Error) => {
    console.error({ event: 'redis_sub_error', message: err.message });
  });

  await Promise.all([pubClient.connect(), subClient.connect()]);
  return createAdapter(pubClient, subClient);
}
