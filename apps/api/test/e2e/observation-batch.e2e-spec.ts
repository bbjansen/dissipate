import 'reflect-metadata';
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { Test } from '@nestjs/testing';
import { INestApplication, ValidationPipe, Module, Global } from '@nestjs/common';
import { FastifyAdapter, NestFastifyApplication } from '@nestjs/platform-fastify';
import request from 'supertest';

process.env['DATABASE_URL'] =
  'postgresql://dissipate:dissipate_test_pw@localhost:5433/dissipate_test';
process.env['REDIS_URL'] = 'redis://localhost:6380';
process.env['RABBITMQ_URL'] = 'amqp://dissipate:dissipate_test_pw@localhost:5673';
process.env['NODE_ENV'] = 'test';
// Required by EpsilonBudgetService — ConfigModule below is loaded without the
// Zod validator so we set these explicitly.
process.env['DP_EPSILON_DAILY_CAP'] = process.env['DP_EPSILON_DAILY_CAP'] ?? '5.0';
process.env['API_KEY_LOOKUP_PEPPER'] = process.env['API_KEY_LOOKUP_PEPPER'] ?? 'f'.repeat(64);

import { ConfigModule } from '@nestjs/config';
import { HealthModule } from '../../src/app/modules/health/health.module';
import {
  DRIZZLE_CONNECTION,
  REDIS_RATELIMIT_CONNECTION,
} from '@dissipate/persistence/database/tokens';
import { CollectorAuthModule } from '../../src/app/modules/collector-auth/collector-auth.module';
import { ObservationModule } from '../../src/app/modules/observation/observation.module';
import { DeletionModule } from '../../src/app/modules/deletion/deletion.module';
import { RabbitmqPublisher } from '@dissipate/common/rabbitmq/rabbitmq.publisher';
import { CacheService } from '@dissipate/common/cache/cache.service';
import { CACHE_MANAGER } from '@nestjs/cache-manager';

const mockCacheStore = new Map<string, unknown>();
const mockCacheManager = {
  get: async (key: string) => mockCacheStore.get(key),
  set: async (key: string, value: unknown) => {
    mockCacheStore.set(key, value);
  },
  del: async (key: string) => {
    mockCacheStore.delete(key);
  },
};

const mockRedis = {
  get: async (_key: string) => null,
  set: async () => 'OK',
  zadd: async () => 1,
  zcard: async () => 0,
  zremrangebyscore: async () => 0,
  expire: async () => 1,
};

const TEST_COLLECTOR_ID = '00000000-0000-0000-0000-000000000001';

const mockTx = {
  insert: (_table: unknown) => ({
    values: (_data: unknown) => ({
      returning: async () => [{ event_id: 'evt-test', observation_id: 'obs-test' }],
      onConflictDoNothing: () => ({
        returning: async () => [{ observation_id: 'obs-test' }],
      }),
    }),
  }),
  update: (_table: unknown) => ({
    set: (_data: unknown) => ({ where: async (_cond: unknown) => undefined }),
  }),
};

const mockDb = {
  execute: async (_query: unknown) => ({
    rows: [
      {
        collector_id: TEST_COLLECTOR_ID,
        tier: 'free',
        trust_score: 0.8,
        active: true,
        regulatory_hold: false,
      },
    ],
    rowCount: 0,
  }),
  insert: () => ({
    values: () => ({
      returning: async () => [{ observation_id: 'obs-test', event_id: 'evt-test' }],
    }),
  }),
  select: () => ({ from: () => ({ where: () => ({ limit: async () => [] }) }) }),
  update: () => ({ set: () => ({ where: async () => undefined }) }),
  transaction: async (cb: (tx: typeof mockTx) => Promise<unknown>) => cb(mockTx),
};

const mockRabbitmq = {
  publishToExchange: async () => undefined,
};

@Global()
@Module({
  providers: [
    { provide: REDIS_RATELIMIT_CONNECTION, useValue: mockRedis },
    { provide: DRIZZLE_CONNECTION, useValue: mockDb },
    { provide: RabbitmqPublisher, useValue: mockRabbitmq },
    { provide: CACHE_MANAGER, useValue: mockCacheManager },
    CacheService,
  ],
  exports: [REDIS_RATELIMIT_CONNECTION, DRIZZLE_CONNECTION, RabbitmqPublisher, CacheService],
})
class MockInfrastructureModule {}

const HEX64 = 'a'.repeat(64);
const VALID_ITEM = {
  platform: 'x_twitter',
  platform_post_id: HEX64,
  platform_author_id: 'b'.repeat(64),
  observed_at: new Date().toISOString(),
  obs_type: 'post',
  dp_epsilon: 1.0,
};

describe('POST /v1/observations/batch (e2e)', () => {
  let app: INestApplication;
  const TEST_API_KEY = 'test-key-' + 'a'.repeat(54);

  beforeAll(async () => {
    const module = await Test.createTestingModule({
      imports: [
        MockInfrastructureModule,
        ConfigModule.forRoot({ isGlobal: true }),
        HealthModule,
        CollectorAuthModule,
        ObservationModule,
        DeletionModule,
      ],
    }).compile();

    app = module.createNestApplication<NestFastifyApplication>(new FastifyAdapter());
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
    await app.init();
    await (app as NestFastifyApplication).getHttpAdapter().getInstance().ready();
  });

  afterAll(() => app.close());

  it('returns 401 without X-API-Key', () =>
    request(app.getHttpServer())
      .post('/v1/observations/batch')
      .send({ observations: [VALID_ITEM], extension_version: '1.0.0' })
      .expect(401));

  it('returns 400 when dp_epsilon is missing (privacy invariant)', () =>
    request(app.getHttpServer())
      .post('/v1/observations/batch')
      .set('X-API-Key', TEST_API_KEY)
      .send({
        observations: [{ ...VALID_ITEM, dp_epsilon: undefined }],
        extension_version: '1.0.0',
      })
      .expect(400));

  it('returns 400 when platform_post_id is not 64-char hex', () =>
    request(app.getHttpServer())
      .post('/v1/observations/batch')
      .set('X-API-Key', TEST_API_KEY)
      .send({
        observations: [{ ...VALID_ITEM, platform_post_id: 'not-hex' }],
        extension_version: '1.0.0',
      })
      .expect(400));

  it('returns 202 Accepted with valid payload', async () => {
    const res = await request(app.getHttpServer())
      .post('/v1/observations/batch')
      .set('X-API-Key', TEST_API_KEY)
      .send({ observations: [VALID_ITEM], extension_version: '1.0.0' })
      .expect(202);

    expect(res.body.total).toBe(1);
    expect(res.body.processing_id).toBeTruthy();
    expect(['accepted', 'duplicate']).toContain(res.body.results[0].status);
  });
});
