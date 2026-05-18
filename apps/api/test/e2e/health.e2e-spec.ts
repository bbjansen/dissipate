import 'reflect-metadata';
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { Test } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import { FastifyAdapter, NestFastifyApplication } from '@nestjs/platform-fastify';
import request from 'supertest';
import { ConfigModule } from '@nestjs/config';
import { HealthModule } from '../../src/app/modules/health/health.module';

describe('Health (e2e)', () => {
  let app: INestApplication;

  beforeAll(async () => {
    const module = await Test.createTestingModule({
      imports: [
        ConfigModule.forRoot({ isGlobal: true }),
        HealthModule,
      ],
    }).compile();
    app = module.createNestApplication<NestFastifyApplication>(new FastifyAdapter());
    await app.init();
    await (app as NestFastifyApplication).getHttpAdapter().getInstance().ready();
  });

  afterAll(() => app.close());

  it('GET /health/live → 200', () =>
    request(app.getHttpServer()).get('/health/live').expect(200));

  it('GET /health/ready → 200 or 503', () =>
    request(app.getHttpServer())
      .get('/health/ready')
      .expect((res) => expect([200, 503]).toContain(res.status)));
});
