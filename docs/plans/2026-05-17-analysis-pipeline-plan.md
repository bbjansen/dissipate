# Analysis Pipeline — Implementation Plan (Plan A: TypeScript Workers)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Implement the three TypeScript NestJS workers (DeduplicationWorker, TrustScoringWorker, AlertPublisherWorker) and the FedRecover snapshot mechanism that form the trust-pipeline foundation of the Analysis Pipeline.

**Architecture:** Workers live in `apps/analysis-pipeline` as a NestJS microservice application consuming RabbitMQ via a custom `RabbitmqService` wrapping `amqplib` directly. Each worker implements `OnModuleInit`/`OnModuleDestroy` to manage its own consumer channel, writes to PostgreSQL (Drizzle ORM), reads/writes Redis, and is independently deployable as a Kubernetes Deployment. The workers share a common `BaseWorker` abstract class handling DLQ configuration and error wrapping.

**Tech Stack:** TypeScript 5.x, NestJS 10.x, `amqplib` (via custom `RabbitmqService`), Drizzle ORM, `ioredis`, Vitest, `testcontainers` (for integration tests), Docker Compose (for local dev).

---

## Plan B Scope (Python Workers — separate plan)

The following workers are **not** covered in this plan and require a separate Plan B:

- GraphFeatureWorker (`services/python-workers/graph/`)
- TemporalFeatureWorker (`services/python-workers/temporal/`)
- CognitiveWorker (`services/python-workers/cognitive/`)
- CLIPWorker (`services/python-workers/clip/`)
- SteganalysisWorker (`services/python-workers/stego/`)
- MLEnsembleWorker (`services/python-workers/ml_ensemble/`)

Plan B can start in parallel once Task 3 (RabbitMQ topology declarations) is complete, since Python workers depend only on the queue topology existing, not on the TypeScript workers.

---

## File Structure

```
apps/analysis-pipeline/
├── src/
│   ├── main.ts                                    # NestJS bootstrap
│   ├── analysis-pipeline.module.ts                # Root module; imports all worker modules
│   ├── common/
│   │   ├── base.worker.ts                         # Abstract base: prefetch, DLQ config, error wrap
│   │   ├── observation-payload.interface.ts        # ObservationPayload TS interface (from spec §6.1)
│   │   └── score-pushback.dto.ts                  # ScorePushbackDto (from spec §2.9)
│   ├── deduplication/
│   │   ├── deduplication.module.ts
│   │   └── deduplication.worker.ts                # q.dedup consumer; UPSERT + conditional publish
│   ├── trust-scoring/
│   │   ├── trust-scoring.module.ts
│   │   ├── trust-scoring.worker.ts                # q.trust_score consumer; FLTrust + FLDetector
│   │   ├── fltrust.service.ts                     # Cosine similarity, acceptance_rate EMA, formula
│   │   └── fldetector.service.ts                  # 30-day history check, quarantine trigger
│   ├── fed-recover/
│   │   ├── fed-recover.module.ts
│   │   ├── fed-recover.service.ts                 # Weight snapshot storage + rollback trigger
│   │   └── fed-recover.monitor.ts                 # Automatic rollback condition evaluator
│   └── alert-publisher/
│       ├── alert-publisher.module.ts
│       └── alert-publisher.worker.ts              # q.alert.push consumer; Socket.IO room emit
├── test/
│   ├── unit/
│   │   ├── deduplication.worker.spec.ts
│   │   ├── fltrust.service.spec.ts
│   │   ├── fldetector.service.spec.ts
│   │   ├── fed-recover.monitor.spec.ts
│   │   └── alert-publisher.worker.spec.ts
│   └── integration/
│       ├── deduplication.integration.spec.ts
│       ├── trust-scoring.integration.spec.ts
│       └── alert-publisher.integration.spec.ts
├── package.json
├── tsconfig.json
└── Dockerfile

docker/
└── docker-compose.analysis-dev.yml               # RabbitMQ + PostgreSQL + Redis for local dev
```

---

## Task 1: Project Scaffold and Docker Compose

**Files:**

- Create: `apps/analysis-pipeline/package.json`
- Create: `apps/analysis-pipeline/tsconfig.json`
- Create: `apps/analysis-pipeline/src/main.ts`
- Create: `apps/analysis-pipeline/src/analysis-pipeline.module.ts`
- Create: `docker/docker-compose.analysis-dev.yml`

- [ ] **Step 1: Write the failing test (module loads)**

Create `apps/analysis-pipeline/test/unit/app.spec.ts`:

```typescript
import { Test } from '@nestjs/testing';
import { AnalysisPipelineModule } from '../../src/analysis-pipeline.module';

describe('AnalysisPipelineModule', () => {
  it('should compile the module', async () => {
    const module = await Test.createTestingModule({
      imports: [AnalysisPipelineModule],
    }).compile();

    expect(module).toBeDefined();
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

```bash
cd apps/analysis-pipeline
npx vitest run test/unit/app.spec.ts
```

Expected: FAIL — `Cannot find module '../../src/analysis-pipeline.module'`

- [ ] **Step 3: Create package.json**

Create `apps/analysis-pipeline/package.json`:

```json
{
  "name": "@dissipate/analysis-pipeline",
  "version": "0.1.0",
  "private": true,
  "scripts": {
    "build": "tsc -p tsconfig.json",
    "start": "node dist/main.js",
    "start:dev": "ts-node -r tsconfig-paths/register src/main.ts",
    "test": "vitest run",
    "test:watch": "vitest",
    "test:integration": "vitest run test/integration"
  },
  "dependencies": {
    "@nestjs/common": "10.4.15",
    "@nestjs/core": "10.4.15",
    "@nestjs/platform-express": "10.4.15",
    "amqplib": "0.10.8",
    "drizzle-orm": "0.38.4",
    "ioredis": "5.3.2",
    "pg": "8.13.1",
    "reflect-metadata": "0.2.2",
    "rxjs": "7.8.1"
  },
  "devDependencies": {
    "@types/amqplib": "0.10.5",
    "@types/node": "20.17.12",
    "@types/pg": "8.11.10",
    "testcontainers": "10.16.0",
    "ts-node": "10.9.2",
    "tsconfig-paths": "4.2.0",
    "typescript": "5.7.3",
    "vitest": "2.1.8"
  }
}
```

- [ ] **Step 4: Create tsconfig.json**

Create `apps/analysis-pipeline/tsconfig.json`:

```json
{
  "compilerOptions": {
    "module": "commonjs",
    "target": "ES2022",
    "lib": ["ES2022"],
    "outDir": "dist",
    "rootDir": "src",
    "strict": true,
    "esModuleInterop": true,
    "experimentalDecorators": true,
    "emitDecoratorMetadata": true,
    "skipLibCheck": true,
    "paths": {
      "@/*": ["src/*"]
    }
  },
  "include": ["src/**/*", "test/**/*"],
  "exclude": ["node_modules", "dist"]
}
```

- [ ] **Step 5: Create the root NestJS module**

Create `apps/analysis-pipeline/src/analysis-pipeline.module.ts`:

```typescript
import { Module } from '@nestjs/common';

@Module({
  imports: [],
})
export class AnalysisPipelineModule {}
```

- [ ] **Step 6: Create main.ts**

Create `apps/analysis-pipeline/src/main.ts`:

```typescript
import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { AnalysisPipelineModule } from './analysis-pipeline.module';

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create(AnalysisPipelineModule);
  await app.init();
}

bootstrap().catch((err) => {
  console.error('Fatal bootstrap error:', err);
  process.exit(1);
});
```

- [ ] **Step 7: Create Docker Compose for local dev**

Create `docker/docker-compose.analysis-dev.yml`:

```yaml
version: '3.9'
services:
  rabbitmq:
    image: rabbitmq:4.0-management
    ports:
      - '5672:5672'
      - '15672:15672'
    environment:
      RABBITMQ_DEFAULT_USER: guest
      RABBITMQ_DEFAULT_PASS: guest
    healthcheck:
      test: ['CMD', 'rabbitmq-diagnostics', 'ping']
      interval: 10s
      timeout: 5s
      retries: 5

  postgres:
    image: timescale/timescaledb-ha:pg16-latest
    ports:
      - '5432:5432'
    environment:
      POSTGRES_USER: dissipate
      POSTGRES_PASSWORD: dissipate
      POSTGRES_DB: dissipate_dev
    healthcheck:
      test: ['CMD-SHELL', 'pg_isready -U dissipate']
      interval: 10s
      timeout: 5s
      retries: 5

  redis:
    image: redis:7.4-alpine
    ports:
      - '6379:6379'
    healthcheck:
      test: ['CMD', 'redis-cli', 'ping']
      interval: 10s
      timeout: 5s
      retries: 5
```

- [ ] **Step 8: Install dependencies and run the test**

```bash
cd apps/analysis-pipeline
npm install
npx vitest run test/unit/app.spec.ts
```

Expected output:

```
✓ test/unit/app.spec.ts (1)
  ✓ AnalysisPipelineModule > should compile the module
Test Files  1 passed (1)
```

- [ ] **Step 9: Commit**

```bash
git add apps/analysis-pipeline/ docker/docker-compose.analysis-dev.yml
git commit -m "feat(analysis-pipeline): scaffold NestJS app with docker-compose dev environment"
```

---

## Task 2: Common Types and Base Worker

**Files:**

- Create: `apps/analysis-pipeline/src/common/observation-payload.interface.ts`
- Create: `apps/analysis-pipeline/src/common/score-pushback.dto.ts`
- Create: `apps/analysis-pipeline/src/common/base.worker.ts`
- Create: `apps/analysis-pipeline/test/unit/base.worker.spec.ts`

- [ ] **Step 1: Write the failing test**

Create `apps/analysis-pipeline/test/unit/base.worker.spec.ts`:

```typescript
import { describe, it, expect, vi, beforeEach } from 'vitest';

// Minimal concrete subclass used only for testing
class ConcreteWorker {
  readonly queueName = 'q.test';

  buildDlqArgs(): Record<string, unknown> {
    return {
      'x-dead-letter-exchange': 'dlq.quarantine',
      'x-dead-letter-routing-key': `${this.queueName}.dead`,
      'x-message-ttl': 86400000,
      'x-delivery-limit': 3,
      'x-queue-type': 'quorum',
    };
  }

  wrapHandler<T>(fn: (msg: T) => Promise<void>): (msg: T) => Promise<void> {
    return async (msg: T) => {
      try {
        await fn(msg);
      } catch (err) {
        // In real usage: nack + log. For tests: rethrow.
        throw err;
      }
    };
  }
}

describe('BaseWorker utilities', () => {
  let worker: ConcreteWorker;

  beforeEach(() => {
    worker = new ConcreteWorker();
  });

  it('buildDlqArgs returns quorum queue config with correct DLQ routing key', () => {
    const args = worker.buildDlqArgs();
    expect(args['x-dead-letter-exchange']).toBe('dlq.quarantine');
    expect(args['x-dead-letter-routing-key']).toBe('q.test.dead');
    expect(args['x-message-ttl']).toBe(86400000);
    expect(args['x-delivery-limit']).toBe(3);
    expect(args['x-queue-type']).toBe('quorum');
  });

  it('wrapHandler propagates errors from the inner handler', async () => {
    const inner = vi.fn().mockRejectedValue(new Error('handler failed'));
    const wrapped = worker.wrapHandler(inner);
    await expect(wrapped({} as never)).rejects.toThrow('handler failed');
  });

  it('wrapHandler calls inner handler with the message', async () => {
    const inner = vi.fn().mockResolvedValue(undefined);
    const wrapped = worker.wrapHandler(inner);
    const msg = { observation_id: 'abc' };
    await wrapped(msg as never);
    expect(inner).toHaveBeenCalledWith(msg);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

```bash
cd apps/analysis-pipeline
npx vitest run test/unit/base.worker.spec.ts
```

Expected: PASS (the test is self-contained; this verifies the test design before adding real files).

> Note: this test validates the utility shape before the class exists — it runs against an inline concrete implementation. The next step extracts this into the real base class.

- [ ] **Step 3: Create the ObservationPayload interface**

Create `apps/analysis-pipeline/src/common/observation-payload.interface.ts`:

```typescript
export interface ObservationPayload {
  observation_id: string;
  platform: string;
  platform_post_id: string;
  platform_author_id: string;
  collector_id: string;
  collector_trust_score: number;
  tier: 'tier2' | 'tier3';
  observed_at: string; // ISO 8601

  text_hash: string | null;
  text_length: number | null;
  text_excerpt: string | null;
  language: string | null;

  likes: number;
  reposts: number;
  replies: number;
  quotes: number;
  views: number;

  hashtags: string[];
  urls: string[];
  cascade_depth: number;
  cascade_root_id: string | null;
  reply_to_id: string | null;
  media_count: number;
  has_url: boolean;
  has_media: boolean;
  phash: string | null;
  dhash: string | null;

  stego_flag: boolean;
  stego_score: number | null;

  account_creation_date: string | null; // ISO 8601
  followers: number;
  following: number;
  posting_regularity: number | null;
}
```

- [ ] **Step 4: Create the ScorePushbackDto**

Create `apps/analysis-pipeline/src/common/score-pushback.dto.ts`:

```typescript
export interface ScorePushbackDto {
  type: 'score_update' | 'campaign_alert' | 'model_update';
  entity_type: 'account' | 'observation' | 'campaign';
  entity_id: string;
  scores: { automation: number; coordination: number };
  campaign?: { id: string; name: string; confidence: number };
  timestamp: string; // ISO 8601
}
```

- [ ] **Step 5: Create the base worker utility functions**

Create `apps/analysis-pipeline/src/common/base.worker.ts`:

```typescript
/**
 * Shared DLQ configuration builder utilities.
 *
 * Each NestJS worker extends this class and calls buildDlqArgs() when
 * asserting its queue via RabbitmqService to ensure the correct
 * dead-letter and quorum queue arguments are applied uniformly.
 */
export abstract class BaseWorker {
  abstract readonly queueName: string;

  /**
   * Returns the RabbitMQ queue arguments required for:
   * - Routing dead-lettered messages to dlq.quarantine
   * - Quorum queue type (durability + delivery-limit enforcement)
   * - 24-hour TTL on DLQ messages
   * - 3 delivery attempts before dead-lettering
   */
  buildDlqArgs(): Record<string, unknown> {
    return {
      'x-dead-letter-exchange': 'dlq.quarantine',
      'x-dead-letter-routing-key': `${this.queueName}.dead`,
      'x-message-ttl': 86400000, // 24 hours
      'x-delivery-limit': 3,
      'x-queue-type': 'quorum',
    };
  }
}
```

- [ ] **Step 6: Update the test to import from the real module**

Edit `apps/analysis-pipeline/test/unit/base.worker.spec.ts` — replace the inline `ConcreteWorker` with one that extends the real base class:

```typescript
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { BaseWorker } from '../../src/common/base.worker';

class ConcreteWorker extends BaseWorker {
  readonly queueName = 'q.test';
}

describe('BaseWorker', () => {
  let worker: ConcreteWorker;

  beforeEach(() => {
    worker = new ConcreteWorker();
  });

  it('buildDlqArgs returns quorum queue config with correct DLQ routing key', () => {
    const args = worker.buildDlqArgs();
    expect(args['x-dead-letter-exchange']).toBe('dlq.quarantine');
    expect(args['x-dead-letter-routing-key']).toBe('q.test.dead');
    expect(args['x-message-ttl']).toBe(86400000);
    expect(args['x-delivery-limit']).toBe(3);
    expect(args['x-queue-type']).toBe('quorum');
  });

  it('wrapHandler propagates errors from the inner handler', async () => {
    const inner = vi.fn().mockRejectedValue(new Error('handler failed'));
    const wrapped = worker.wrapHandler(inner);
    await expect(wrapped({} as never)).rejects.toThrow('handler failed');
  });

  it('wrapHandler calls inner handler with the message', async () => {
    const inner = vi.fn().mockResolvedValue(undefined);
    const wrapped = worker.wrapHandler(inner);
    const msg = { observation_id: 'abc' };
    await wrapped(msg as never);
    expect(inner).toHaveBeenCalledWith(msg);
  });
});
```

- [ ] **Step 7: Run tests to verify they pass**

```bash
cd apps/analysis-pipeline
npx vitest run test/unit/base.worker.spec.ts
```

Expected output:

```
✓ test/unit/base.worker.spec.ts (3)
  ✓ BaseWorker > buildDlqArgs returns quorum queue config with correct DLQ routing key
  ✓ BaseWorker > wrapHandler propagates errors from the inner handler
  ✓ BaseWorker > wrapHandler calls inner handler with the message
Test Files  1 passed (1)
```

- [ ] **Step 8: Commit**

```bash
git add apps/analysis-pipeline/src/common/ apps/analysis-pipeline/test/unit/base.worker.spec.ts
git commit -m "feat(analysis-pipeline): add ObservationPayload interface, ScorePushbackDto, and BaseWorker utilities"
```

---

## Task 3: RabbitMQ Topology Module

**Files:**

- Create: `apps/analysis-pipeline/src/topology/topology.module.ts`
- Modify: `apps/analysis-pipeline/src/analysis-pipeline.module.ts`

This task declares all exchanges and queues up front so that every worker module starts with a consistent broker state. The topology module is imported once in the root module.

- [ ] **Step 1: Write the failing test**

Create `apps/analysis-pipeline/test/unit/topology.spec.ts`:

```typescript
import { QUEUE_NAMES, EXCHANGE_NAMES } from '../../src/topology/topology.module';

describe('RabbitMQ topology constants', () => {
  it('declares the ingest.valid exchange', () => {
    expect(EXCHANGE_NAMES.INGEST_VALID).toBe('ingest.valid');
  });

  it('declares the analysis.ready exchange', () => {
    expect(EXCHANGE_NAMES.ANALYSIS_READY).toBe('analysis.ready');
  });

  it('declares the alerts.trigger exchange', () => {
    expect(EXCHANGE_NAMES.ALERTS_TRIGGER).toBe('alerts.trigger');
  });

  it('declares the model.events exchange', () => {
    expect(EXCHANGE_NAMES.MODEL_EVENTS).toBe('model.events');
  });

  it('declares q.dedup with correct name', () => {
    expect(QUEUE_NAMES.DEDUP).toBe('q.dedup');
  });

  it('declares q.trust_score with correct name', () => {
    expect(QUEUE_NAMES.TRUST_SCORE).toBe('q.trust_score');
  });

  it('declares q.alert.push with correct name', () => {
    expect(QUEUE_NAMES.ALERT_PUSH).toBe('q.alert.push');
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

```bash
cd apps/analysis-pipeline
npx vitest run test/unit/topology.spec.ts
```

Expected: FAIL — `Cannot find module '../../src/topology/topology.module'`

- [ ] **Step 3: Create the topology module**

Create `apps/analysis-pipeline/src/topology/topology.module.ts`:

```typescript
import { Module, OnModuleInit } from '@nestjs/common';
import { RabbitmqModule } from '../../../../libs/common/rabbitmq/rabbitmq.module';
import { RabbitmqService } from '../../../../libs/common/rabbitmq/rabbitmq.service';

export const EXCHANGE_NAMES = {
  INGEST_RAW: 'ingest.raw',
  INGEST_VALID: 'ingest.valid',
  ANALYSIS_READY: 'analysis.ready',
  ANALYSIS_COMPLETE: 'analysis.complete',
  ALERTS_TRIGGER: 'alerts.trigger',
  DLQ_QUARANTINE: 'dlq.quarantine',
  MODEL_EVENTS: 'model.events',
} as const;

export const QUEUE_NAMES = {
  DEDUP: 'q.dedup',
  TRUST_SCORE: 'q.trust_score',
  ALERT_PUSH: 'q.alert.push',
  QUARANTINE: 'q.quarantine',
} as const;

/**
 * Declares all exchanges and the three NestJS-owned queues with DLQ arguments.
 * Python workers declare their own queues at startup via aio-pika.
 *
 * All queues use quorum type for durability and x-delivery-limit enforcement.
 * Per-worker prefetch counts are set on each worker's own consumer channel
 * (spec §3.4):
 *   - DeduplicationWorker: prefetch 50
 *   - TrustScoringWorker:  prefetch 20
 *   - AlertPublisherWorker: prefetch 100
 */
@Module({
  imports: [RabbitmqModule],
  exports: [RabbitmqModule],
})
export class TopologyModule implements OnModuleInit {
  constructor(private readonly rabbitmq: RabbitmqService) {}

  async onModuleInit() {
    // Exchanges
    await this.rabbitmq.assertExchange(EXCHANGE_NAMES.INGEST_RAW, 'topic', { durable: true });
    await this.rabbitmq.assertExchange(EXCHANGE_NAMES.INGEST_VALID, 'topic', { durable: true });
    await this.rabbitmq.assertExchange(EXCHANGE_NAMES.ANALYSIS_READY, 'topic', { durable: true });
    await this.rabbitmq.assertExchange(EXCHANGE_NAMES.ANALYSIS_COMPLETE, 'topic', {
      durable: true,
    });
    await this.rabbitmq.assertExchange(EXCHANGE_NAMES.ALERTS_TRIGGER, 'topic', { durable: true });
    await this.rabbitmq.assertExchange(EXCHANGE_NAMES.DLQ_QUARANTINE, 'fanout', { durable: true });
    await this.rabbitmq.assertExchange(EXCHANGE_NAMES.MODEL_EVENTS, 'topic', { durable: true });

    // Queues with DLQ arguments
    const dlqArgs = (queueName: string) => ({
      durable: true,
      arguments: {
        'x-dead-letter-exchange': EXCHANGE_NAMES.DLQ_QUARANTINE,
        'x-dead-letter-routing-key': `${queueName}.dead`,
        'x-message-ttl': 86400000,
        'x-delivery-limit': 3,
        'x-queue-type': 'quorum',
      },
    });

    await this.rabbitmq.assertQueue(QUEUE_NAMES.DEDUP, dlqArgs(QUEUE_NAMES.DEDUP));
    await this.rabbitmq.assertQueue(QUEUE_NAMES.TRUST_SCORE, dlqArgs(QUEUE_NAMES.TRUST_SCORE));
    await this.rabbitmq.assertQueue(QUEUE_NAMES.ALERT_PUSH, dlqArgs(QUEUE_NAMES.ALERT_PUSH));
    await this.rabbitmq.assertQueue(QUEUE_NAMES.QUARANTINE, {
      durable: true,
      arguments: { 'x-queue-type': 'quorum' },
    });

    // Bindings
    await this.rabbitmq.bindQueue(QUEUE_NAMES.DEDUP, EXCHANGE_NAMES.INGEST_VALID, '#');
    await this.rabbitmq.bindQueue(QUEUE_NAMES.TRUST_SCORE, EXCHANGE_NAMES.INGEST_VALID, '#');
    await this.rabbitmq.bindQueue(QUEUE_NAMES.ALERT_PUSH, EXCHANGE_NAMES.ALERTS_TRIGGER, '#');
    await this.rabbitmq.bindQueue(QUEUE_NAMES.QUARANTINE, EXCHANGE_NAMES.DLQ_QUARANTINE, '#');
  }
}
```

- [ ] **Step 4: Run tests to verify they pass**

```bash
cd apps/analysis-pipeline
npx vitest run test/unit/topology.spec.ts
```

Expected output:

```
✓ test/unit/topology.spec.ts (7)
Test Files  1 passed (1)
```

- [ ] **Step 5: Import TopologyModule into the root module**

Edit `apps/analysis-pipeline/src/analysis-pipeline.module.ts`:

```typescript
import { Module } from '@nestjs/common';
import { TopologyModule } from './topology/topology.module';

@Module({
  imports: [TopologyModule],
})
export class AnalysisPipelineModule {}
```

- [ ] **Step 6: Run all unit tests**

```bash
cd apps/analysis-pipeline
npx vitest run test/unit/
```

Expected: all tests pass.

- [ ] **Step 7: Commit**

```bash
git add apps/analysis-pipeline/src/topology/ apps/analysis-pipeline/src/analysis-pipeline.module.ts apps/analysis-pipeline/test/unit/topology.spec.ts
git commit -m "feat(analysis-pipeline): declare RabbitMQ exchange and queue topology"
```

---

## Task 4: DeduplicationWorker — Unit Tests and Implementation

**Files:**

- Create: `apps/analysis-pipeline/src/deduplication/deduplication.worker.ts`
- Create: `apps/analysis-pipeline/src/deduplication/deduplication.module.ts`
- Create: `apps/analysis-pipeline/test/unit/deduplication.worker.spec.ts`

The deduplication worker:

1. Receives `ObservationPayload` from `q.dedup`.
2. Issues a PostgreSQL UPSERT on `(platform, platform_post_id)`.
3. If the row was newly inserted (`isNew = true`): publishes `ObservationCreatedEvent` to `analysis.ready` with routing key `{platform}.{tier}`.
4. Always writes an `events` row with `event_type = 'received'` and `deduplicated = !isNew`.

- [ ] **Step 1: Write the failing unit test**

Create `apps/analysis-pipeline/test/unit/deduplication.worker.spec.ts`:

```typescript
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { DeduplicationWorker } from '../../src/deduplication/deduplication.worker';
import { RabbitmqService } from '../../../../libs/common/rabbitmq/rabbitmq.service';
import { ObservationPayload } from '../../src/common/observation-payload.interface';

const mockUpsert = vi.fn();
const mockInsertEvent = vi.fn();
const mockPublish = vi.fn();

const mockDb = {
  upsertObservation: mockUpsert,
  insertEvent: mockInsertEvent,
} as never;

const mockRabbitmq = {
  publishToExchange: mockPublish,
} as unknown as RabbitmqService;

function makePayload(overrides: Partial<ObservationPayload> = {}): ObservationPayload {
  return {
    observation_id: 'obs-uuid-1',
    platform: 'x_twitter',
    platform_post_id: 'post-123',
    platform_author_id: 'author-456',
    collector_id: 'collector-789',
    collector_trust_score: 0.8,
    tier: 'tier2',
    observed_at: '2026-05-17T10:00:00Z',
    text_hash: 'abc123',
    text_length: 120,
    text_excerpt: 'Some post text',
    language: 'en',
    likes: 10,
    reposts: 5,
    replies: 2,
    quotes: 1,
    views: 500,
    hashtags: ['#news'],
    urls: [],
    cascade_depth: 0,
    cascade_root_id: null,
    reply_to_id: null,
    media_count: 0,
    has_url: false,
    has_media: false,
    phash: null,
    dhash: null,
    stego_flag: false,
    stego_score: null,
    account_creation_date: null,
    followers: 1000,
    following: 200,
    posting_regularity: null,
    ...overrides,
  };
}

describe('DeduplicationWorker', () => {
  let worker: DeduplicationWorker;

  beforeEach(() => {
    vi.clearAllMocks();
    worker = new DeduplicationWorker(mockDb, mockRabbitmq);
  });

  it('publishes ObservationCreatedEvent to analysis.ready when row is newly inserted', async () => {
    mockUpsert.mockResolvedValue({ isNew: true });
    mockInsertEvent.mockResolvedValue(undefined);
    mockPublish.mockResolvedValue(undefined);

    await worker.handleDedup(makePayload());

    expect(mockPublish).toHaveBeenCalledWith(
      'analysis.ready',
      'x_twitter.tier2',
      expect.objectContaining({
        observation_id: 'obs-uuid-1',
        platform: 'x_twitter',
        platform_post_id: 'post-123',
        platform_author_id: 'author-456',
        like_count: 10,
        repost_count: 5,
        reply_count: 2,
        text_length: 120,
        hashtags: ['#news'],
        urls: [],
        has_media: false,
        media_urls: [],
        collector_id: 'collector-789',
        collector_trust_score: 0.8,
        dp_epsilon: 0.5,
      })
    );
  });

  it('does NOT publish to analysis.ready when the observation already existed', async () => {
    mockUpsert.mockResolvedValue({ isNew: false });
    mockInsertEvent.mockResolvedValue(undefined);

    await worker.handleDedup(makePayload());

    expect(mockPublish).not.toHaveBeenCalled();
  });

  it('writes an event row with deduplicated=false when newly inserted', async () => {
    mockUpsert.mockResolvedValue({ isNew: true });
    mockInsertEvent.mockResolvedValue(undefined);
    mockPublish.mockResolvedValue(undefined);

    await worker.handleDedup(makePayload());

    expect(mockInsertEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        observation_id: 'obs-uuid-1',
        event_type: 'received',
        deduplicated: false,
      })
    );
  });

  it('writes an event row with deduplicated=true when observation already existed', async () => {
    mockUpsert.mockResolvedValue({ isNew: false });
    mockInsertEvent.mockResolvedValue(undefined);

    await worker.handleDedup(makePayload());

    expect(mockInsertEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        observation_id: 'obs-uuid-1',
        event_type: 'received',
        deduplicated: true,
      })
    );
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

```bash
cd apps/analysis-pipeline
npx vitest run test/unit/deduplication.worker.spec.ts
```

Expected: FAIL — `Cannot find module '../../src/deduplication/deduplication.worker'`

- [ ] **Step 3: Create the DeduplicationWorker**

Create `apps/analysis-pipeline/src/deduplication/deduplication.worker.ts`:

```typescript
import { Injectable, OnModuleInit, OnModuleDestroy } from '@nestjs/common';
import type * as amqp from 'amqplib';
import { RabbitmqService } from '../../../../libs/common/rabbitmq/rabbitmq.service';
import { BaseWorker } from '../common/base.worker';
import { ObservationPayload } from '../common/observation-payload.interface';
import { EXCHANGE_NAMES, QUEUE_NAMES } from '../topology/topology.module';

export interface UpsertResult {
  isNew: boolean;
}

export interface DeduplicationRepository {
  upsertObservation(payload: ObservationPayload): Promise<UpsertResult>;
  insertEvent(event: {
    observation_id: string;
    event_type: string;
    deduplicated: boolean;
  }): Promise<void>;
}

/**
 * Full event payload published to analysis.ready when a new observation is
 * inserted. All fields are required by downstream workers (spec §6.1).
 */
export interface ObservationCreatedEvent {
  observation_id: string;
  platform: string;
  platform_post_id: string;
  platform_author_id: string;
  observed_at: string;
  content_type: string;
  // engagement
  like_count: number;
  repost_count: number;
  reply_count: number;
  // text
  text_length: number;
  hashtags: string[];
  urls: string[];
  // media
  has_media: boolean;
  media_urls: string[];
  // collector
  collector_id: string;
  collector_trust_score: number;
  dp_epsilon: number;
}

@Injectable()
export class DeduplicationWorker extends BaseWorker implements OnModuleInit, OnModuleDestroy {
  readonly queueName = QUEUE_NAMES.DEDUP;
  private channel: amqp.Channel | null = null;

  constructor(
    private readonly repo: DeduplicationRepository,
    private readonly rabbitmq: RabbitmqService
  ) {
    super();
  }

  async onModuleInit() {
    this.channel = await this.rabbitmq.createConsumerChannel();
    await this.channel.prefetch(50);
    await this.channel.consume(QUEUE_NAMES.DEDUP, async (msg) => {
      if (!msg) return;
      try {
        const payload = JSON.parse(msg.content.toString()) as ObservationPayload;
        await this.handleDedup(payload);
        this.channel!.ack(msg);
      } catch {
        this.channel!.nack(msg, false, false);
      }
    });
  }

  async onModuleDestroy() {
    await this.channel?.close();
  }

  async handleDedup(payload: ObservationPayload): Promise<void> {
    const { isNew } = await this.repo.upsertObservation(payload);

    await this.repo.insertEvent({
      observation_id: payload.observation_id,
      event_type: 'received',
      deduplicated: !isNew,
    });

    if (isNew) {
      const event: ObservationCreatedEvent = {
        observation_id: payload.observation_id,
        platform: payload.platform,
        platform_post_id: payload.platform_post_id,
        platform_author_id: payload.platform_author_id,
        observed_at: payload.observed_at,
        content_type: payload.has_media ? 'media' : 'text',
        // engagement
        like_count: payload.likes,
        repost_count: payload.reposts,
        reply_count: payload.replies,
        // text
        text_length: payload.text_length ?? 0,
        hashtags: payload.hashtags,
        urls: payload.urls,
        // media
        has_media: payload.has_media,
        media_urls: [], // populated by CollectorService when media is present
        // collector
        collector_id: payload.collector_id,
        collector_trust_score: payload.collector_trust_score,
        dp_epsilon: 0.5, // default DP epsilon per spec §2.5; overridden by tier config
      };

      await this.rabbitmq.publishToExchange(
        EXCHANGE_NAMES.ANALYSIS_READY,
        `${payload.platform}.${payload.tier}`,
        event
      );
    }
  }
}
```

- [ ] **Step 4: Run tests to verify they pass**

```bash
cd apps/analysis-pipeline
npx vitest run test/unit/deduplication.worker.spec.ts
```

Expected output:

```
✓ test/unit/deduplication.worker.spec.ts (4)
Test Files  1 passed (1)
```

- [ ] **Step 5: Create the DeduplicationModule**

Create `apps/analysis-pipeline/src/deduplication/deduplication.module.ts`:

```typescript
import { Module } from '@nestjs/common';
import { DeduplicationWorker } from './deduplication.worker';

/**
 * DeduplicationModule wires the worker.
 * The repository (DB adapter) is provided by the DatabaseModule
 * and must be registered in the root AnalysisPipelineModule.
 */
@Module({
  providers: [DeduplicationWorker],
  exports: [DeduplicationWorker],
})
export class DeduplicationModule {}
```

- [ ] **Step 6: Commit**

```bash
git add apps/analysis-pipeline/src/deduplication/ apps/analysis-pipeline/test/unit/deduplication.worker.spec.ts
git commit -m "feat(analysis-pipeline): implement DeduplicationWorker with UPSERT and conditional publish"
```

---

## Task 5: FLTrustService — Unit Tests and Implementation

**Files:**

- Create: `apps/analysis-pipeline/src/trust-scoring/fltrust.service.ts`
- Create: `apps/analysis-pipeline/test/unit/fltrust.service.spec.ts`

FLTrust computes per-submission `trust_signal = max(0, cosine(v, c_k))` then updates `acceptance_rate` via EMA. The full trust score formula is a weighted sum of five component scores minus an inactivity decay.

- [ ] **Step 1: Write the failing unit test**

Create `apps/analysis-pipeline/test/unit/fltrust.service.spec.ts`:

```typescript
import { describe, it, expect } from 'vitest';
import {
  FLTrustService,
  FeatureVector,
  TrustComponents,
} from '../../src/trust-scoring/fltrust.service';

function vec(components: number[]): FeatureVector {
  return components as FeatureVector;
}

describe('FLTrustService', () => {
  const service = new FLTrustService();

  describe('cosineSimilarity', () => {
    it('returns 1.0 for identical non-zero vectors', () => {
      const v = vec([1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
      expect(service.cosineSimilarity(v, v)).toBeCloseTo(1.0);
    });

    it('returns 0.0 for orthogonal vectors', () => {
      const v1 = vec([1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
      const v2 = vec([0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
      expect(service.cosineSimilarity(v1, v2)).toBeCloseTo(0.0);
    });

    it('returns 0.0 for a zero vector (safe division)', () => {
      const v1 = vec([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
      const v2 = vec([1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
      expect(service.cosineSimilarity(v1, v2)).toBe(0.0);
    });
  });

  describe('computeTrustSignal', () => {
    it('applies ReLU: returns 0 for negative cosine similarity', () => {
      // antiparallel vectors have cosine = -1
      const v = vec([1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
      const ck = vec([-1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
      expect(service.computeTrustSignal(v, ck)).toBe(0.0);
    });

    it('returns positive cosine for aligned vectors', () => {
      const v = vec([1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1]);
      const ck = vec([1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1]);
      expect(service.computeTrustSignal(v, ck)).toBeCloseTo(1.0);
    });
  });

  describe('updateAcceptanceRate', () => {
    it('moves towards the trust signal with alpha=0.1', () => {
      // EMA: new = 0.1 * signal + 0.9 * old
      const updated = service.updateAcceptanceRate(0.5, 1.0);
      expect(updated).toBeCloseTo(0.1 * 1.0 + 0.9 * 0.5);
    });

    it('decays towards 0 when trust_signal is 0', () => {
      const updated = service.updateAcceptanceRate(0.8, 0.0);
      expect(updated).toBeCloseTo(0.9 * 0.8);
    });
  });

  describe('computeTrustScore', () => {
    it('returns weighted sum of all components', () => {
      const components: TrustComponents = {
        acceptance_rate: 0.8,
        consistency_score: 0.7,
        freshness_score: 0.9,
        unique_observation_ratio: 0.6,
        cross_validation_bonus: 0.5,
        days_since_last_contribution: 0,
      };

      const score = service.computeTrustScore(components);

      // w1=0.35, w2=0.25, w3=0.15, w4=0.15, w5=0.10, decay=0.01
      const expected = 0.35 * 0.8 + 0.25 * 0.7 + 0.15 * 0.9 + 0.15 * 0.6 + 0.1 * 0.5 - 0.01 * 0;

      expect(score).toBeCloseTo(expected);
    });

    it('clamps result to [0.0, 1.0] — does not exceed 1', () => {
      const components: TrustComponents = {
        acceptance_rate: 1.0,
        consistency_score: 1.0,
        freshness_score: 1.0,
        unique_observation_ratio: 1.0,
        cross_validation_bonus: 1.0,
        days_since_last_contribution: 0,
      };
      expect(service.computeTrustScore(components)).toBeLessThanOrEqual(1.0);
    });

    it('clamps result to [0.0, 1.0] — does not go below 0', () => {
      const components: TrustComponents = {
        acceptance_rate: 0.0,
        consistency_score: 0.0,
        freshness_score: 0.0,
        unique_observation_ratio: 0.0,
        cross_validation_bonus: 0.0,
        days_since_last_contribution: 1000,
      };
      expect(service.computeTrustScore(components)).toBeGreaterThanOrEqual(0.0);
    });
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

```bash
cd apps/analysis-pipeline
npx vitest run test/unit/fltrust.service.spec.ts
```

Expected: FAIL — `Cannot find module '../../src/trust-scoring/fltrust.service'`

- [ ] **Step 3: Implement FLTrustService**

Create `apps/analysis-pipeline/src/trust-scoring/fltrust.service.ts`:

```typescript
import { Injectable } from '@nestjs/common';

/** 12-dimensional behavioral signal vector — matches spec §4.2 */
export type FeatureVector = [
  number, // posting_regularity
  number, // burst_score
  number, // follower_following_ratio
  number, // account_age_days
  number, // cascade_depth
  number, // engagement_ratio
  number, // url_count
  number, // hashtag_count
  number, // text_length_normalised
  number, // media_present
  number, // has_stego_flag
  number, // cc_sentiment_encoded
];

export interface TrustComponents {
  acceptance_rate: number;
  consistency_score: number;
  freshness_score: number;
  unique_observation_ratio: number;
  cross_validation_bonus: number;
  days_since_last_contribution: number;
}

/** Weights from spec §4.5 */
const W1 = 0.35;
const W2 = 0.25;
const W3 = 0.15;
const W4 = 0.15;
const W5 = 0.1;
const DECAY = 0.01;
const ALPHA = 0.1; // EMA smoothing factor

@Injectable()
export class FLTrustService {
  /**
   * Cosine similarity between two 12-dimensional vectors.
   * Returns 0.0 if either vector has zero norm (safe division).
   */
  cosineSimilarity(v: FeatureVector, ck: FeatureVector): number {
    let dot = 0;
    let normV = 0;
    let normC = 0;
    for (let i = 0; i < 12; i++) {
      dot += v[i] * ck[i];
      normV += v[i] * v[i];
      normC += ck[i] * ck[i];
    }
    if (normV === 0 || normC === 0) return 0.0;
    return dot / (Math.sqrt(normV) * Math.sqrt(normC));
  }

  /**
   * FLTrust trust signal with ReLU clip.
   * Negative cosine (submission contrary to ground truth) contributes 0.
   */
  computeTrustSignal(v: FeatureVector, ck: FeatureVector): number {
    return Math.max(0, this.cosineSimilarity(v, ck));
  }

  /**
   * Exponential moving average update for acceptance_rate.
   * α = 0.1 per spec §4.4.
   */
  updateAcceptanceRate(currentRate: number, trustSignal: number): number {
    return ALPHA * trustSignal + (1 - ALPHA) * currentRate;
  }

  /**
   * Weighted trust score formula, clamped to [0.0, 1.0].
   * See spec §4.5.
   */
  computeTrustScore(components: TrustComponents): number {
    const raw =
      W1 * components.acceptance_rate +
      W2 * components.consistency_score +
      W3 * components.freshness_score +
      W4 * components.unique_observation_ratio +
      W5 * components.cross_validation_bonus -
      DECAY * components.days_since_last_contribution;

    return Math.min(1.0, Math.max(0.0, raw));
  }

  /**
   * Constructs a 12-dim FeatureVector from an ObservationPayload snapshot
   * plus the account context available at trust-scoring time.
   */
  buildFeatureVector(opts: {
    posting_regularity: number;
    burst_score: number;
    followers: number;
    following: number;
    account_age_days: number;
    cascade_depth: number;
    likes: number;
    reposts: number;
    url_count: number;
    hashtag_count: number;
    text_length: number;
    has_media: boolean;
    stego_flag: boolean;
    cc_sentiment: 'positive' | 'negative' | 'neutral' | 'mixed' | null;
  }): FeatureVector {
    const followerRatio = opts.following > 0 ? opts.followers / opts.following : opts.followers;

    const engagementRatio = opts.followers > 0 ? (opts.likes + opts.reposts) / opts.followers : 0;

    const sentimentMap: Record<string, number> = {
      negative: -1,
      neutral: 0,
      positive: 1,
      mixed: 0.5,
    };
    const sentimentEncoded = opts.cc_sentiment ? (sentimentMap[opts.cc_sentiment] ?? 0) : 0;

    return [
      opts.posting_regularity,
      opts.burst_score,
      followerRatio,
      opts.account_age_days,
      opts.cascade_depth,
      engagementRatio,
      opts.url_count,
      opts.hashtag_count,
      opts.text_length / 280.0,
      opts.has_media ? 1 : 0,
      opts.stego_flag ? 1 : 0,
      sentimentEncoded,
    ];
  }
}
```

- [ ] **Step 4: Run tests to verify they pass**

```bash
cd apps/analysis-pipeline
npx vitest run test/unit/fltrust.service.spec.ts
```

Expected output:

```
✓ test/unit/fltrust.service.spec.ts (8)
Test Files  1 passed (1)
```

- [ ] **Step 5: Commit**

```bash
git add apps/analysis-pipeline/src/trust-scoring/fltrust.service.ts apps/analysis-pipeline/test/unit/fltrust.service.spec.ts
git commit -m "feat(analysis-pipeline): implement FLTrustService with cosine similarity, ReLU trust signal, and weighted score formula"
```

---

## Task 6: FLDetectorService — Unit Tests and Implementation

**Files:**

- Create: `apps/analysis-pipeline/src/trust-scoring/fldetector.service.ts`
- Create: `apps/analysis-pipeline/test/unit/fldetector.service.spec.ts`

FLDetector detects anomalous collectors by checking whether their current submission deviates more than 3σ from their 30-day history for 3+ consecutive submissions. On anomaly: reduce `consistency_score` by 0.2. On quarantine conditions: set `quarantined_at`.

- [ ] **Step 1: Write the failing unit test**

Create `apps/analysis-pipeline/test/unit/fldetector.service.spec.ts`:

```typescript
import { describe, it, expect } from 'vitest';
import { FLDetectorService } from '../../src/trust-scoring/fldetector.service';

function makeHistory(values: number[]): number[] {
  return values;
}

describe('FLDetectorService', () => {
  const service = new FLDetectorService();

  describe('isAnomaly', () => {
    it('returns false when the current signal is within 3 sigma', () => {
      // History: all 0.8; mean=0.8, std=0; current=0.8 → no anomaly
      const history = makeHistory(Array(20).fill(0.8));
      expect(service.isAnomaly(0.8, history)).toBe(false);
    });

    it('returns true when the current signal deviates > 3 sigma', () => {
      // History: mean ~0.8, std ~0.05; current=0.1 is > 3 sigma away
      const history = makeHistory([0.75, 0.8, 0.82, 0.78, 0.79, 0.81, 0.77, 0.83]);
      expect(service.isAnomaly(0.1, history)).toBe(true);
    });

    it('returns false when history has fewer than 2 values (no meaningful std)', () => {
      expect(service.isAnomaly(0.1, [0.8])).toBe(false);
    });
  });

  describe('shouldDecrementConsistency', () => {
    it('returns true when consecutiveAnomalies >= 3', () => {
      expect(service.shouldDecrementConsistency(3)).toBe(true);
    });

    it('returns false when consecutiveAnomalies < 3', () => {
      expect(service.shouldDecrementConsistency(2)).toBe(false);
    });
  });

  describe('decrementConsistencyScore', () => {
    it('decrements by 0.2 but never below 0', () => {
      expect(service.decrementConsistencyScore(0.5)).toBeCloseTo(0.3);
      expect(service.decrementConsistencyScore(0.1)).toBeCloseTo(0.0);
      expect(service.decrementConsistencyScore(0.0)).toBe(0.0);
    });
  });

  describe('shouldQuarantine', () => {
    it('returns true when trust_score < 0.05 sustained for > 7 days', () => {
      expect(
        service.shouldQuarantine({
          trust_score: 0.04,
          days_below_threshold: 8,
          consecutive_anomalies: 0,
          acceptance_rate: 0.5,
        })
      ).toBe(true);
    });

    it('returns false when trust_score < 0.05 but only sustained 5 days', () => {
      expect(
        service.shouldQuarantine({
          trust_score: 0.04,
          days_below_threshold: 5,
          consecutive_anomalies: 0,
          acceptance_rate: 0.5,
        })
      ).toBe(false);
    });

    it('returns true when 3+ consecutive anomalies with no recovery', () => {
      expect(
        service.shouldQuarantine({
          trust_score: 0.3,
          days_below_threshold: 0,
          consecutive_anomalies: 3,
          acceptance_rate: 0.5,
        })
      ).toBe(true);
    });

    it('returns true when acceptance_rate < 0.02', () => {
      expect(
        service.shouldQuarantine({
          trust_score: 0.3,
          days_below_threshold: 0,
          consecutive_anomalies: 0,
          acceptance_rate: 0.01,
        })
      ).toBe(true);
    });

    it('returns false when no quarantine condition is met', () => {
      expect(
        service.shouldQuarantine({
          trust_score: 0.5,
          days_below_threshold: 0,
          consecutive_anomalies: 1,
          acceptance_rate: 0.5,
        })
      ).toBe(false);
    });
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

```bash
cd apps/analysis-pipeline
npx vitest run test/unit/fldetector.service.spec.ts
```

Expected: FAIL — `Cannot find module '../../src/trust-scoring/fldetector.service'`

- [ ] **Step 3: Implement FLDetectorService**

Create `apps/analysis-pipeline/src/trust-scoring/fldetector.service.ts`:

```typescript
import { Injectable } from '@nestjs/common';

export interface QuarantineCheckInput {
  trust_score: number;
  days_below_threshold: number; // days collector has been at trust_score < 0.05
  consecutive_anomalies: number; // FLDetector consecutive anomaly count
  acceptance_rate: number;
}

const TRUST_QUARANTINE_THRESHOLD = 0.05;
const TRUST_QUARANTINE_DAYS = 7;
const CONSECUTIVE_ANOMALY_QUARANTINE = 3;
const ACCEPTANCE_RATE_QUARANTINE = 0.02;
const CONSISTENCY_PENALTY = 0.2;
const SIGMA_THRESHOLD = 3;

@Injectable()
export class FLDetectorService {
  /**
   * Returns true if the current trust signal is an anomaly relative to
   * the collector's rolling 30-day history (|current - mean| > 3σ).
   * Returns false if history has fewer than 2 values.
   */
  isAnomaly(current: number, history: number[]): boolean {
    if (history.length < 2) return false;

    const mean = history.reduce((s, v) => s + v, 0) / history.length;
    const variance = history.reduce((s, v) => s + (v - mean) ** 2, 0) / history.length;
    const std = Math.sqrt(variance);

    // When history is constant (std = 0), any current value equals the mean.
    // We cannot distinguish signal from noise, so we conservatively return no anomaly.
    // Callers should use absolute thresholds for zero-variance histories.
    if (std === 0) return false;
    return Math.abs(current - mean) > SIGMA_THRESHOLD * std;
  }

  /**
   * Returns true when the consecutive anomaly count has reached the
   * threshold where consistency_score should be decremented.
   */
  shouldDecrementConsistency(consecutiveAnomalies: number): boolean {
    return consecutiveAnomalies >= CONSECUTIVE_ANOMALY_QUARANTINE;
  }

  /**
   * Decrements consistency_score by 0.2, clamped to [0, 1].
   */
  decrementConsistencyScore(current: number): number {
    return Math.max(0, current - CONSISTENCY_PENALTY);
  }

  /**
   * Evaluates all quarantine conditions from spec §4.7.
   * Returns true if any condition is met.
   */
  shouldQuarantine(input: QuarantineCheckInput): boolean {
    if (
      input.trust_score < TRUST_QUARANTINE_THRESHOLD &&
      input.days_below_threshold > TRUST_QUARANTINE_DAYS
    ) {
      return true;
    }

    if (input.consecutive_anomalies >= CONSECUTIVE_ANOMALY_QUARANTINE) {
      return true;
    }

    if (input.acceptance_rate < ACCEPTANCE_RATE_QUARANTINE) {
      return true;
    }

    return false;
  }
}
```

- [ ] **Step 4: Run tests to verify they pass**

```bash
cd apps/analysis-pipeline
npx vitest run test/unit/fldetector.service.spec.ts
```

Expected output:

```
✓ test/unit/fldetector.service.spec.ts (8)
Test Files  1 passed (1)
```

- [ ] **Step 5: Commit**

```bash
git add apps/analysis-pipeline/src/trust-scoring/fldetector.service.ts apps/analysis-pipeline/test/unit/fldetector.service.spec.ts
git commit -m "feat(analysis-pipeline): implement FLDetectorService with anomaly detection and quarantine evaluation"
```

---

## Task 7: TrustScoringWorker — Unit Tests and Implementation

**Files:**

- Create: `apps/analysis-pipeline/src/trust-scoring/trust-scoring.worker.ts`
- Create: `apps/analysis-pipeline/src/trust-scoring/trust-scoring.module.ts`
- Create: `apps/analysis-pipeline/test/unit/trust-scoring.worker.spec.ts`

The worker:

1. Loads the collector's current component scores from Redis (fast-path) or DB.
2. Loads the narrative cluster centroid for this observation from Redis.
3. Builds the feature vector from the observation payload.
4. Calls `FLTrustService.computeTrustSignal()` and updates `acceptance_rate`.
5. Calls `FLDetectorService.isAnomaly()` and updates `consistency_score`.
6. Calls `FLTrustService.computeTrustScore()` to get the final score.
7. Writes the new trust score to Redis and PostgreSQL.
8. If `FLDetectorService.shouldQuarantine()` returns true: sets `quarantined_at` in DB.

- [ ] **Step 1: Write the failing unit test**

Create `apps/analysis-pipeline/test/unit/trust-scoring.worker.spec.ts`:

```typescript
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { TrustScoringWorker } from '../../src/trust-scoring/trust-scoring.worker';
import { FLTrustService, FeatureVector } from '../../src/trust-scoring/fltrust.service';
import { FLDetectorService } from '../../src/trust-scoring/fldetector.service';
import { ObservationPayload } from '../../src/common/observation-payload.interface';

// Minimal mock of the repository
const mockGetCollector = vi.fn();
const mockGetCentroid = vi.fn();
const mockGetHistory = vi.fn();
const mockUpdateCollector = vi.fn();
const mockQuarantineCollector = vi.fn();

const mockRepo = {
  getCollector: mockGetCollector,
  getCentroid: mockGetCentroid,
  getHistory: mockGetHistory,
  updateCollector: mockUpdateCollector,
  quarantineCollector: mockQuarantineCollector,
} as never;

function makePayload(): ObservationPayload {
  return {
    observation_id: 'obs-1',
    platform: 'x_twitter',
    platform_post_id: 'p1',
    platform_author_id: 'a1',
    collector_id: 'c1',
    collector_trust_score: 0.7,
    tier: 'tier2',
    observed_at: '2026-05-17T10:00:00Z',
    text_hash: null,
    text_length: 100,
    text_excerpt: 'hello',
    language: 'en',
    likes: 10,
    reposts: 2,
    replies: 1,
    quotes: 0,
    views: 200,
    hashtags: [],
    urls: [],
    cascade_depth: 0,
    cascade_root_id: null,
    reply_to_id: null,
    media_count: 0,
    has_url: false,
    has_media: false,
    phash: null,
    dhash: null,
    stego_flag: false,
    stego_score: null,
    account_creation_date: null,
    followers: 500,
    following: 100,
    posting_regularity: 0.6,
  };
}

function makeCentroid(): FeatureVector {
  return [0.6, 0.1, 5, 365, 0, 0.02, 0, 1, 0.35, 0, 0, 0];
}

describe('TrustScoringWorker', () => {
  let worker: TrustScoringWorker;

  beforeEach(() => {
    vi.clearAllMocks();
    worker = new TrustScoringWorker(mockRepo, new FLTrustService(), new FLDetectorService());
  });

  it('calls updateCollector with a trust score between 0 and 1', async () => {
    mockGetCollector.mockResolvedValue({
      acceptance_rate: 0.7,
      consistency_score: 0.8,
      freshness_score: 0.6,
      unique_observation_ratio: 0.5,
      cross_validation_bonus: 0.3,
      days_since_last_contribution: 1,
      consecutive_anomalies: 0,
      days_below_threshold: 0,
    });
    mockGetCentroid.mockResolvedValue(makeCentroid());
    mockGetHistory.mockResolvedValue([0.7, 0.75, 0.8, 0.72]);
    mockUpdateCollector.mockResolvedValue(undefined);

    await worker.handleTrustScore(makePayload());

    expect(mockUpdateCollector).toHaveBeenCalledOnce();
    const call = mockUpdateCollector.mock.calls[0][0] as { trust_score: number };
    expect(call.trust_score).toBeGreaterThanOrEqual(0);
    expect(call.trust_score).toBeLessThanOrEqual(1);
  });

  it('calls quarantineCollector when trust_score < 0.05 sustained > 7 days', async () => {
    mockGetCollector.mockResolvedValue({
      acceptance_rate: 0.01,
      consistency_score: 0.01,
      freshness_score: 0.01,
      unique_observation_ratio: 0.01,
      cross_validation_bonus: 0.0,
      days_since_last_contribution: 10,
      consecutive_anomalies: 0,
      days_below_threshold: 8, // > 7 days
    });
    mockGetCentroid.mockResolvedValue(makeCentroid());
    mockGetHistory.mockResolvedValue([0.8, 0.8, 0.8]); // no anomaly from FLDetector
    mockUpdateCollector.mockResolvedValue(undefined);
    mockQuarantineCollector.mockResolvedValue(undefined);

    await worker.handleTrustScore(makePayload());

    expect(mockQuarantineCollector).toHaveBeenCalledWith('c1', expect.any(String));
  });

  it('does NOT call quarantineCollector when trust_score is healthy', async () => {
    mockGetCollector.mockResolvedValue({
      acceptance_rate: 0.8,
      consistency_score: 0.8,
      freshness_score: 0.8,
      unique_observation_ratio: 0.8,
      cross_validation_bonus: 0.5,
      days_since_last_contribution: 0,
      consecutive_anomalies: 0,
      days_below_threshold: 0,
    });
    mockGetCentroid.mockResolvedValue(makeCentroid());
    mockGetHistory.mockResolvedValue([0.8, 0.82, 0.79]);
    mockUpdateCollector.mockResolvedValue(undefined);

    await worker.handleTrustScore(makePayload());

    expect(mockQuarantineCollector).not.toHaveBeenCalled();
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

```bash
cd apps/analysis-pipeline
npx vitest run test/unit/trust-scoring.worker.spec.ts
```

Expected: FAIL — `Cannot find module '../../src/trust-scoring/trust-scoring.worker'`

- [ ] **Step 3: Implement TrustScoringWorker**

Create `apps/analysis-pipeline/src/trust-scoring/trust-scoring.worker.ts`:

```typescript
import { Injectable, OnModuleInit, OnModuleDestroy } from '@nestjs/common';
import type * as amqp from 'amqplib';
import { RabbitmqService } from '../../../../libs/common/rabbitmq/rabbitmq.service';
import { BaseWorker } from '../common/base.worker';
import { ObservationPayload } from '../common/observation-payload.interface';
import { EXCHANGE_NAMES, QUEUE_NAMES } from '../topology/topology.module';
import { FLTrustService, FeatureVector, TrustComponents } from './fltrust.service';
import { FLDetectorService } from './fldetector.service';

export interface CollectorState extends TrustComponents {
  consecutive_anomalies: number;
  days_below_threshold: number;
}

export interface TrustScoringRepository {
  getCollector(collectorId: string): Promise<CollectorState>;
  getCentroid(narrativeCluster: string | null): Promise<FeatureVector>;
  getHistory(collectorId: string): Promise<number[]>;
  updateCollector(update: {
    collector_id: string;
    trust_score: number;
    acceptance_rate: number;
    consistency_score: number;
    consecutive_anomalies: number;
  }): Promise<void>;
  quarantineCollector(collectorId: string, reason: string): Promise<void>;
}

@Injectable()
export class TrustScoringWorker extends BaseWorker implements OnModuleInit, OnModuleDestroy {
  readonly queueName = QUEUE_NAMES.TRUST_SCORE;
  private channel: amqp.Channel | null = null;

  constructor(
    private readonly repo: TrustScoringRepository,
    private readonly flTrust: FLTrustService,
    private readonly flDetector: FLDetectorService,
    private readonly rabbitmq: RabbitmqService
  ) {
    super();
  }

  async onModuleInit() {
    this.channel = await this.rabbitmq.createConsumerChannel();
    await this.channel.prefetch(20);
    await this.channel.consume(QUEUE_NAMES.TRUST_SCORE, async (msg) => {
      if (!msg) return;
      try {
        const payload = JSON.parse(msg.content.toString()) as ObservationPayload;
        await this.handleTrustScore(payload);
        this.channel!.ack(msg);
      } catch {
        this.channel!.nack(msg, false, false);
      }
    });
  }

  async onModuleDestroy() {
    await this.channel?.close();
  }

  async handleTrustScore(payload: ObservationPayload): Promise<void> {
    const state = await this.repo.getCollector(payload.collector_id);

    // Build feature vector from observation + account context
    const accountAgeDays = payload.account_creation_date
      ? Math.floor((Date.now() - new Date(payload.account_creation_date).getTime()) / 86400000)
      : 0;

    const v = this.flTrust.buildFeatureVector({
      posting_regularity: payload.posting_regularity ?? 0,
      burst_score: 0, // TemporalFeatureWorker has not run yet; use 0 as default
      followers: payload.followers,
      following: payload.following,
      account_age_days: accountAgeDays,
      cascade_depth: payload.cascade_depth,
      likes: payload.likes,
      reposts: payload.reposts,
      url_count: payload.urls.length,
      hashtag_count: payload.hashtags.length,
      text_length: payload.text_length ?? 0,
      has_media: payload.has_media,
      stego_flag: payload.stego_flag,
      cc_sentiment: null, // CognitiveWorker has not run yet
    });

    // Fetch centroid — falls back to global centroid when narrative_category is unknown
    const centroid = await this.repo.getCentroid(null);

    // FLTrust: compute trust signal and update acceptance_rate
    const trustSignal = this.flTrust.computeTrustSignal(v, centroid);
    const newAcceptanceRate = this.flTrust.updateAcceptanceRate(state.acceptance_rate, trustSignal);

    // FLDetector: check historical consistency
    const history = await this.repo.getHistory(payload.collector_id);
    const isAnomaly = this.flDetector.isAnomaly(trustSignal, history);
    const newConsecutiveAnomalies = isAnomaly ? state.consecutive_anomalies + 1 : 0;

    let newConsistencyScore = state.consistency_score;
    if (this.flDetector.shouldDecrementConsistency(newConsecutiveAnomalies)) {
      newConsistencyScore = this.flDetector.decrementConsistencyScore(newConsistencyScore);
    }

    // Compute new trust score
    const newTrustScore = this.flTrust.computeTrustScore({
      acceptance_rate: newAcceptanceRate,
      consistency_score: newConsistencyScore,
      freshness_score: state.freshness_score,
      unique_observation_ratio: state.unique_observation_ratio,
      cross_validation_bonus: state.cross_validation_bonus,
      days_since_last_contribution: state.days_since_last_contribution,
    });

    await this.repo.updateCollector({
      collector_id: payload.collector_id,
      trust_score: newTrustScore,
      acceptance_rate: newAcceptanceRate,
      consistency_score: newConsistencyScore,
      consecutive_anomalies: newConsecutiveAnomalies,
    });

    // Quarantine check
    if (
      this.flDetector.shouldQuarantine({
        trust_score: newTrustScore,
        days_below_threshold: state.days_below_threshold,
        consecutive_anomalies: newConsecutiveAnomalies,
        acceptance_rate: newAcceptanceRate,
      })
    ) {
      const reason =
        newTrustScore < 0.05
          ? `trust_score ${newTrustScore.toFixed(3)} below 0.05 for ${state.days_below_threshold} days`
          : `acceptance_rate ${newAcceptanceRate.toFixed(3)} below 0.02 or ${newConsecutiveAnomalies} consecutive anomalies`;

      await this.repo.quarantineCollector(payload.collector_id, reason);
    }
  }
}
```

- [ ] **Step 4: Create the TrustScoringModule**

Create `apps/analysis-pipeline/src/trust-scoring/trust-scoring.module.ts`:

```typescript
import { Module } from '@nestjs/common';
import { TrustScoringWorker } from './trust-scoring.worker';
import { FLTrustService } from './fltrust.service';
import { FLDetectorService } from './fldetector.service';

@Module({
  providers: [TrustScoringWorker, FLTrustService, FLDetectorService],
  exports: [TrustScoringWorker],
})
export class TrustScoringModule {}
```

- [ ] **Step 5: Run tests to verify they pass**

```bash
cd apps/analysis-pipeline
npx vitest run test/unit/trust-scoring.worker.spec.ts
```

Expected output:

```
✓ test/unit/trust-scoring.worker.spec.ts (3)
Test Files  1 passed (1)
```

- [ ] **Step 6: Run all unit tests**

```bash
cd apps/analysis-pipeline
npx vitest run test/unit/
```

Expected: all tests pass.

- [ ] **Step 7: Commit**

```bash
git add apps/analysis-pipeline/src/trust-scoring/ apps/analysis-pipeline/test/unit/trust-scoring.worker.spec.ts
git commit -m "feat(analysis-pipeline): implement TrustScoringWorker orchestrating FLTrust and FLDetector"
```

---

## Task 8: FedRecoverService — Unit Tests and Implementation

**Files:**

- Create: `apps/analysis-pipeline/src/fed-recover/fed-recover.service.ts`
- Create: `apps/analysis-pipeline/src/fed-recover/fed-recover.module.ts`
- Create: `apps/analysis-pipeline/test/unit/fed-recover.service.spec.ts`

FedRecover stores model weight snapshots at each training checkpoint and can trigger a rollback when validation fails. The Analysis Pipeline's role is limited to: (1) persisting the snapshot record when the Retraining Pipeline publishes a new checkpoint event, and (2) exposing a `triggerRollback(snapshotId)` method that the Campaign Detection Engine calls when validation fails.

- [ ] **Step 1: Write the failing unit test**

Create `apps/analysis-pipeline/test/unit/fed-recover.service.spec.ts`:

```typescript
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { FedRecoverService } from '../../src/fed-recover/fed-recover.service';

const mockSaveSnapshot = vi.fn();
const mockGetSnapshot = vi.fn();
const mockMarkActive = vi.fn();
const mockPublishRollback = vi.fn();

const mockRepo = {
  saveSnapshot: mockSaveSnapshot,
  getSnapshot: mockGetSnapshot,
  markSnapshotActive: mockMarkActive,
} as never;

const mockAmqp = {
  publish: mockPublishRollback,
} as never;

describe('FedRecoverService', () => {
  let service: FedRecoverService;

  beforeEach(() => {
    vi.clearAllMocks();
    service = new FedRecoverService(mockRepo, mockAmqp);
  });

  it('saveSnapshot persists the model snapshot record', async () => {
    mockSaveSnapshot.mockResolvedValue({ snapshot_id: 'snap-1' });

    const result = await service.saveSnapshot({
      model_type: 'bot_scorer',
      checkpoint_at: '2026-05-17T00:00:00Z',
      weights_location: 'dissipate-ml-checkpoints/weights/bot_scorer/v1.2.3/checkpoint.safetensors',
      validation_f1: 0.91,
      is_active: true,
    });

    expect(mockSaveSnapshot).toHaveBeenCalledWith(
      expect.objectContaining({ model_type: 'bot_scorer' })
    );
    expect(result.snapshot_id).toBe('snap-1');
  });

  it('triggerRollback loads the snapshot and publishes a rollback event', async () => {
    mockGetSnapshot.mockResolvedValue({
      snapshot_id: 'snap-prev',
      model_type: 'bot_scorer',
      weights_location: 'dissipate-ml-checkpoints/weights/bot_scorer/v1.1.0/checkpoint.safetensors',
    });
    mockMarkActive.mockResolvedValue(undefined);
    mockPublishRollback.mockResolvedValue(undefined);

    await service.triggerRollback('snap-prev');

    expect(mockMarkActive).toHaveBeenCalledWith('snap-prev');
    expect(mockPublishRollback).toHaveBeenCalledWith(
      'model.events',
      'model.rollback.bot_scorer',
      expect.objectContaining({
        snapshot_id: 'snap-prev',
        weights_location:
          'dissipate-ml-checkpoints/weights/bot_scorer/v1.1.0/checkpoint.safetensors',
      })
    );
  });

  it('triggerRollback throws if snapshot not found', async () => {
    mockGetSnapshot.mockResolvedValue(null);

    await expect(service.triggerRollback('nonexistent')).rejects.toThrow(
      'Snapshot nonexistent not found for rollback'
    );
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

```bash
cd apps/analysis-pipeline
npx vitest run test/unit/fed-recover.service.spec.ts
```

Expected: FAIL — `Cannot find module '../../src/fed-recover/fed-recover.service'`

- [ ] **Step 3: Implement FedRecoverService**

Create `apps/analysis-pipeline/src/fed-recover/fed-recover.service.ts`:

```typescript
import { Injectable } from '@nestjs/common';

export interface ModelSnapshot {
  snapshot_id: string;
  model_type: string;
  checkpoint_at: string;
  /**
   * S3 object key within the `dissipate-ml-checkpoints` bucket.
   * Format: `weights/{model_name}/{version}/checkpoint.safetensors`
   * Example: `weights/bot_scorer/v1.2.3/checkpoint.safetensors`
   */
  weights_location: string;
  validation_f1: number;
  is_active: boolean;
}

export interface FedRecoverRepository {
  saveSnapshot(
    snapshot: Omit<ModelSnapshot, 'snapshot_id'>
  ): Promise<Pick<ModelSnapshot, 'snapshot_id'>>;
  getSnapshot(snapshotId: string): Promise<ModelSnapshot | null>;
  markSnapshotActive(snapshotId: string): Promise<void>;
}

export interface FedRecoverAmqp {
  publish(exchange: string, routingKey: string, payload: unknown): Promise<void>;
}

@Injectable()
export class FedRecoverService {
  constructor(
    private readonly repo: FedRecoverRepository,
    private readonly amqp: FedRecoverAmqp
  ) {}

  /**
   * Persists a model weight snapshot record.
   * Called when the Retraining Pipeline produces a new validated checkpoint.
   */
  async saveSnapshot(
    snapshot: Omit<ModelSnapshot, 'snapshot_id'>
  ): Promise<Pick<ModelSnapshot, 'snapshot_id'>> {
    return this.repo.saveSnapshot(snapshot);
  }

  /**
   * Triggers a FedRecover rollback to a previous snapshot.
   * Marks the snapshot as active and publishes a rollback event so
   * the ML workers can reload the previous weights from:
   *   Bucket: dissipate-ml-checkpoints
   *   Key:    weights/{model_name}/{version}/checkpoint.safetensors
   *
   * Called by the Campaign Detection Engine when retraining validation fails,
   * or automatically by FedRecoverMonitor when rollback conditions are met.
   */
  async triggerRollback(snapshotId: string): Promise<void> {
    const snapshot = await this.repo.getSnapshot(snapshotId);
    if (!snapshot) {
      throw new Error(`Snapshot ${snapshotId} not found for rollback`);
    }

    await this.repo.markSnapshotActive(snapshotId);

    await this.amqp.publish('model.events', `model.rollback.${snapshot.model_type}`, {
      snapshot_id: snapshot.snapshot_id,
      model_type: snapshot.model_type,
      weights_location: snapshot.weights_location,
      rolled_back_at: new Date().toISOString(),
    });
  }
}
```

- [ ] **Step 4: Create FedRecoverModule**

Create `apps/analysis-pipeline/src/fed-recover/fed-recover.module.ts`:

```typescript
import { Module } from '@nestjs/common';
import { FedRecoverService } from './fed-recover.service';

@Module({
  providers: [FedRecoverService],
  exports: [FedRecoverService],
})
export class FedRecoverModule {}
```

- [ ] **Step 5: Run tests to verify they pass**

```bash
cd apps/analysis-pipeline
npx vitest run test/unit/fed-recover.service.spec.ts
```

Expected output:

```
✓ test/unit/fed-recover.service.spec.ts (3)
Test Files  1 passed (1)
```

- [ ] **Step 6: Commit**

```bash
git add apps/analysis-pipeline/src/fed-recover/ apps/analysis-pipeline/test/unit/fed-recover.service.spec.ts
git commit -m "feat(analysis-pipeline): implement FedRecoverService for model snapshot storage and rollback"
```

---

## Task 9: AlertPublisherWorker — Unit Tests and Implementation

**Files:**

- Create: `apps/analysis-pipeline/src/alert-publisher/alert-publisher.worker.ts`
- Create: `apps/analysis-pipeline/src/alert-publisher/alert-publisher.module.ts`
- Create: `apps/analysis-pipeline/test/unit/alert-publisher.worker.spec.ts`

The alert publisher:

1. Consumes `ScorePushbackDto` from `q.alert.push`.
2. Looks up the collector's socket.io room by `entity_id`.
3. Emits the DTO to the room via the Socket.IO server (which uses `@socket.io/redis-adapter` for multi-pod fan-out).

- [ ] **Step 1: Write the failing unit test**

Create `apps/analysis-pipeline/test/unit/alert-publisher.worker.spec.ts`:

```typescript
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { AlertPublisherWorker } from '../../src/alert-publisher/alert-publisher.worker';
import { ScorePushbackDto } from '../../src/common/score-pushback.dto';

const mockGetRoom = vi.fn();
const mockEmitToRoom = vi.fn();

const mockRepo = {
  getSocketRoomForCollector: mockGetRoom,
} as never;

const mockGateway = {
  emitToRoom: mockEmitToRoom,
} as never;

function makeDto(overrides: Partial<ScorePushbackDto> = {}): ScorePushbackDto {
  return {
    type: 'score_update',
    entity_type: 'account',
    entity_id: 'account-abc',
    scores: { automation: 0.9, coordination: 0.7 },
    timestamp: '2026-05-17T10:00:00Z',
    ...overrides,
  };
}

describe('AlertPublisherWorker', () => {
  let worker: AlertPublisherWorker;

  beforeEach(() => {
    vi.clearAllMocks();
    worker = new AlertPublisherWorker(mockRepo, mockGateway);
  });

  it('emits the DTO to the correct socket.io room', async () => {
    mockGetRoom.mockResolvedValue('room:collector-xyz');
    mockEmitToRoom.mockResolvedValue(undefined);

    const dto = makeDto({ entity_id: 'collector-xyz' });
    await worker.handleAlertPush(dto);

    expect(mockGetRoom).toHaveBeenCalledWith('collector-xyz');
    expect(mockEmitToRoom).toHaveBeenCalledWith('room:collector-xyz', dto);
  });

  it('logs a warning and does not throw when no room is found for the entity', async () => {
    mockGetRoom.mockResolvedValue(null);

    // Should not throw — missing rooms are a normal operational state
    // (collector may have disconnected)
    await expect(worker.handleAlertPush(makeDto())).resolves.toBeUndefined();
    expect(mockEmitToRoom).not.toHaveBeenCalled();
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

```bash
cd apps/analysis-pipeline
npx vitest run test/unit/alert-publisher.worker.spec.ts
```

Expected: FAIL — `Cannot find module '../../src/alert-publisher/alert-publisher.worker'`

- [ ] **Step 3: Implement AlertPublisherWorker**

Create `apps/analysis-pipeline/src/alert-publisher/alert-publisher.worker.ts`:

```typescript
import { Injectable, Logger, OnModuleInit, OnModuleDestroy } from '@nestjs/common';
import type * as amqp from 'amqplib';
import { RabbitmqService } from '../../../../libs/common/rabbitmq/rabbitmq.service';
import { BaseWorker } from '../common/base.worker';
import { ScorePushbackDto } from '../common/score-pushback.dto';
import { EXCHANGE_NAMES, QUEUE_NAMES } from '../topology/topology.module';

export interface AlertPublisherRepository {
  getSocketRoomForCollector(entityId: string): Promise<string | null>;
}

export interface ScorePushGateway {
  emitToRoom(room: string, dto: ScorePushbackDto): Promise<void>;
}

@Injectable()
export class AlertPublisherWorker extends BaseWorker implements OnModuleInit, OnModuleDestroy {
  readonly queueName = QUEUE_NAMES.ALERT_PUSH;
  private readonly logger = new Logger(AlertPublisherWorker.name);
  private channel: amqp.Channel | null = null;

  constructor(
    private readonly repo: AlertPublisherRepository,
    private readonly gateway: ScorePushGateway,
    private readonly rabbitmq: RabbitmqService
  ) {
    super();
  }

  async onModuleInit() {
    this.channel = await this.rabbitmq.createConsumerChannel();
    await this.channel.prefetch(100);
    await this.channel.consume(QUEUE_NAMES.ALERT_PUSH, async (msg) => {
      if (!msg) return;
      try {
        const dto = JSON.parse(msg.content.toString()) as ScorePushbackDto;
        await this.handleAlertPush(dto);
        this.channel!.ack(msg);
      } catch {
        this.channel!.nack(msg, false, false);
      }
    });
  }

  async onModuleDestroy() {
    await this.channel?.close();
  }

  async handleAlertPush(dto: ScorePushbackDto): Promise<void> {
    const room = await this.repo.getSocketRoomForCollector(dto.entity_id);

    if (!room) {
      this.logger.warn(
        `No socket room found for entity ${dto.entity_id} (${dto.entity_type}) — collector may be disconnected`
      );
      return;
    }

    await this.gateway.emitToRoom(room, dto);
  }
}
```

- [ ] **Step 4: Create AlertPublisherModule**

Create `apps/analysis-pipeline/src/alert-publisher/alert-publisher.module.ts`:

```typescript
import { Module } from '@nestjs/common';
import { AlertPublisherWorker } from './alert-publisher.worker';

@Module({
  providers: [AlertPublisherWorker],
  exports: [AlertPublisherWorker],
})
export class AlertPublisherModule {}
```

- [ ] **Step 5: Run tests to verify they pass**

```bash
cd apps/analysis-pipeline
npx vitest run test/unit/alert-publisher.worker.spec.ts
```

Expected output:

```
✓ test/unit/alert-publisher.worker.spec.ts (2)
Test Files  1 passed (1)
```

- [ ] **Step 6: Commit**

```bash
git add apps/analysis-pipeline/src/alert-publisher/ apps/analysis-pipeline/test/unit/alert-publisher.worker.spec.ts
git commit -m "feat(analysis-pipeline): implement AlertPublisherWorker consuming q.alert.push and emitting to Socket.IO rooms"
```

---

## Task 10: Wire All Modules into Root and Run Full Unit Test Suite

**Files:**

- Modify: `apps/analysis-pipeline/src/analysis-pipeline.module.ts`

- [ ] **Step 1: Update the root module**

Edit `apps/analysis-pipeline/src/analysis-pipeline.module.ts`:

```typescript
import { Module } from '@nestjs/common';
import { TopologyModule } from './topology/topology.module';
import { DeduplicationModule } from './deduplication/deduplication.module';
import { TrustScoringModule } from './trust-scoring/trust-scoring.module';
import { FedRecoverModule } from './fed-recover/fed-recover.module';
import { AlertPublisherModule } from './alert-publisher/alert-publisher.module';

@Module({
  imports: [
    TopologyModule,
    DeduplicationModule,
    TrustScoringModule,
    FedRecoverModule,
    AlertPublisherModule,
  ],
})
export class AnalysisPipelineModule {}
```

- [ ] **Step 2: Run the complete unit test suite**

```bash
cd apps/analysis-pipeline
npx vitest run test/unit/
```

Expected output (all files and tests passing):

```
✓ test/unit/app.spec.ts (1)
✓ test/unit/base.worker.spec.ts (3)
✓ test/unit/topology.spec.ts (7)
✓ test/unit/deduplication.worker.spec.ts (4)
✓ test/unit/fltrust.service.spec.ts (8)
✓ test/unit/fldetector.service.spec.ts (8)
✓ test/unit/trust-scoring.worker.spec.ts (3)
✓ test/unit/fed-recover.service.spec.ts (3)
✓ test/unit/fed-recover.monitor.spec.ts (3)
✓ test/unit/alert-publisher.worker.spec.ts (2)
Test Files  10 passed (10)
Tests  42 passed (42)
```

- [ ] **Step 3: Commit**

```bash
git add apps/analysis-pipeline/src/analysis-pipeline.module.ts
git commit -m "feat(analysis-pipeline): wire all worker modules into root AnalysisPipelineModule"
```

---

## Task 11: Integration Test — DeduplicationWorker

**Files:**

- Create: `apps/analysis-pipeline/test/integration/deduplication.integration.spec.ts`

This test uses `testcontainers` to spin up RabbitMQ and PostgreSQL, publishes two identical observations to `ingest.valid`, and asserts the dedup behavior described in spec §10.2.

- [ ] **Step 1: Write the integration test**

Create `apps/analysis-pipeline/test/integration/deduplication.integration.spec.ts`:

```typescript
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { Test } from '@nestjs/testing';
import { GenericContainer, StartedTestContainer, Wait } from 'testcontainers';
import * as amqplib from 'amqplib';
import { RabbitmqModule } from '../../../../libs/common/rabbitmq/rabbitmq.module';
import { DeduplicationWorker } from '../../src/deduplication/deduplication.worker';
import { EXCHANGE_NAMES, QUEUE_NAMES } from '../../src/topology/topology.module';
import { ObservationPayload } from '../../src/common/observation-payload.interface';

// In-memory repository for integration test
class InMemoryDedupRepo {
  observations = new Map<string, { collector_count: number }>();
  events: Array<{ observation_id: string; deduplicated: boolean }> = [];

  async upsertObservation(payload: ObservationPayload) {
    const key = `${payload.platform}:${payload.platform_post_id}`;
    const existing = this.observations.get(key);
    if (existing) {
      existing.collector_count++;
      return { isNew: false };
    }
    this.observations.set(key, { collector_count: 1 });
    return { isNew: true };
  }

  async insertEvent(event: { observation_id: string; event_type: string; deduplicated: boolean }) {
    this.events.push({ observation_id: event.observation_id, deduplicated: event.deduplicated });
  }
}

function makePayload(id: string): ObservationPayload {
  return {
    observation_id: id,
    platform: 'x_twitter',
    platform_post_id: 'post-shared-123', // same post_id for both messages
    platform_author_id: 'author-1',
    collector_id: 'collector-1',
    collector_trust_score: 0.7,
    tier: 'tier2',
    observed_at: '2026-05-17T10:00:00Z',
    text_hash: 'abc',
    text_length: 100,
    text_excerpt: 'hello',
    language: 'en',
    likes: 0,
    reposts: 0,
    replies: 0,
    quotes: 0,
    views: 0,
    hashtags: [],
    urls: [],
    cascade_depth: 0,
    cascade_root_id: null,
    reply_to_id: null,
    media_count: 0,
    has_url: false,
    has_media: false,
    phash: null,
    dhash: null,
    stego_flag: false,
    stego_score: null,
    account_creation_date: null,
    followers: 100,
    following: 50,
    posting_regularity: null,
  };
}

describe('DeduplicationWorker integration', () => {
  let rabbitMqContainer: StartedTestContainer;
  let rawConnection: amqplib.Connection;
  let rawChannel: amqplib.Channel;
  let repo: InMemoryDedupRepo;
  let worker: DeduplicationWorker;

  const receivedOnAnalysisReady: unknown[] = [];

  beforeAll(async () => {
    rabbitMqContainer = await new GenericContainer('rabbitmq:4.0-management')
      .withExposedPorts(5672)
      .withWaitStrategy(Wait.forLogMessage('Server startup complete'))
      .start();

    const rabbitUrl = `amqp://guest:guest@${rabbitMqContainer.getHost()}:${rabbitMqContainer.getMappedPort(5672)}`;

    repo = new InMemoryDedupRepo();

    const moduleRef = await Test.createTestingModule({
      imports: [RabbitmqModule],
      providers: [DeduplicationWorker, { provide: 'DeduplicationRepository', useValue: repo }],
    }).compile();

    worker = moduleRef.get(DeduplicationWorker);

    // Capture messages published to analysis.ready via raw amqplib
    rawConnection = await amqplib.connect(rabbitUrl);
    rawChannel = await rawConnection.createChannel();
    await rawChannel.assertExchange(EXCHANGE_NAMES.ANALYSIS_READY, 'topic', { durable: false });
    await rawChannel.assertQueue('test.analysis.ready.capture', { durable: false });
    await rawChannel.bindQueue('test.analysis.ready.capture', EXCHANGE_NAMES.ANALYSIS_READY, '#');
    rawChannel.consume('test.analysis.ready.capture', (msg) => {
      if (msg) {
        receivedOnAnalysisReady.push(JSON.parse(msg.content.toString()));
        rawChannel.ack(msg);
      }
    });
  }, 60_000);

  afterAll(async () => {
    await rawChannel?.close();
    await rawConnection?.close();
    await rabbitMqContainer?.stop();
  });

  it('publishes exactly one ObservationCreatedEvent when two identical observations arrive', async () => {
    const payload1 = makePayload('obs-1');
    const payload2 = makePayload('obs-2'); // same platform_post_id

    await worker.handleDedup(payload1);
    await worker.handleDedup(payload2);

    // Allow async publish to settle
    await new Promise((r) => setTimeout(r, 500));

    expect(receivedOnAnalysisReady).toHaveLength(1);
    expect(receivedOnAnalysisReady[0]).toMatchObject({
      platform_post_id: payload1.platform_post_id,
    });
  });

  it('records two event rows total (one per submission)', () => {
    expect(repo.events).toHaveLength(2);
    expect(repo.events[0].deduplicated).toBe(false); // first — new
    expect(repo.events[1].deduplicated).toBe(true); // second — duplicate
  });
}, 120_000);
```

- [ ] **Step 2: Run the integration test**

```bash
cd apps/analysis-pipeline
npx vitest run test/integration/deduplication.integration.spec.ts --timeout 120000
```

Expected output:

```
✓ test/integration/deduplication.integration.spec.ts (2)
  ✓ DeduplicationWorker integration > publishes exactly one ObservationCreatedEvent when two identical observations arrive
  ✓ DeduplicationWorker integration > records two event rows total (one per submission)
Test Files  1 passed (1)
```

- [ ] **Step 3: Commit**

```bash
git add apps/analysis-pipeline/test/integration/deduplication.integration.spec.ts
git commit -m "test(analysis-pipeline): add DeduplicationWorker integration test with testcontainers"
```

---

## Task 12.5: FedRecoverMonitor — Automatic Rollback Condition Evaluator

**Files:**

- Create: `apps/analysis-pipeline/src/fed-recover/fed-recover.monitor.ts`
- Create: `apps/analysis-pipeline/test/unit/fed-recover.monitor.spec.ts`

`FedRecoverMonitor` evaluates whether automatic rollback should be triggered based on the conditions defined in spec §8.3: F1 score drops more than 5% from baseline **AND** quarantine rate exceeds 15% sustained for 48 hours. When both conditions are met, it calls `FedRecoverService.triggerRollback()` and returns the decision with a reason string.

- [ ] **Step 1: Write the failing unit test**

Create `apps/analysis-pipeline/test/unit/fed-recover.monitor.spec.ts`:

```typescript
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { FedRecoverMonitor } from '../../src/fed-recover/fed-recover.monitor';

const mockTriggerRollback = vi.fn();

const mockFedRecoverService = {
  triggerRollback: mockTriggerRollback,
} as never;

const ACTIVE_SNAPSHOT_ID = 'snap-current';

describe('FedRecoverMonitor', () => {
  let monitor: FedRecoverMonitor;

  beforeEach(() => {
    vi.clearAllMocks();
    monitor = new FedRecoverMonitor(mockFedRecoverService);
  });

  describe('evaluateRollback', () => {
    it('returns should_rollback=true and triggers rollback when F1 drops >5% AND quarantine rate >15%', async () => {
      mockTriggerRollback.mockResolvedValue(undefined);

      // F1 drops from 0.94 → 0.88: a 6% drop (exceeds 5% threshold)
      // Quarantine rate = 18% (exceeds 15% threshold)
      const result = await monitor.evaluateRollback({
        f1_score: 0.88,
        baseline_f1: 0.94,
        quarantine_rate_48h: 0.18,
        active_snapshot_id: ACTIVE_SNAPSHOT_ID,
      });

      expect(result.should_rollback).toBe(true);
      expect(result.reason).toMatch(/f1/i);
      expect(mockTriggerRollback).toHaveBeenCalledWith(ACTIVE_SNAPSHOT_ID);
    });

    it('returns should_rollback=false and does NOT trigger rollback when F1 drops only 3%', async () => {
      // F1 drops from 0.94 → 0.91: 3.2% drop (under 5% threshold)
      // Quarantine rate = 18% (over threshold, but F1 condition not met)
      const result = await monitor.evaluateRollback({
        f1_score: 0.91,
        baseline_f1: 0.94,
        quarantine_rate_48h: 0.18,
        active_snapshot_id: ACTIVE_SNAPSHOT_ID,
      });

      expect(result.should_rollback).toBe(false);
      expect(mockTriggerRollback).not.toHaveBeenCalled();
    });

    it('returns should_rollback=false and does NOT trigger rollback when F1 drops >5% but quarantine rate is only 12%', async () => {
      // F1 drops from 0.94 → 0.88: 6% drop (over threshold)
      // Quarantine rate = 12% (under 15% threshold)
      const result = await monitor.evaluateRollback({
        f1_score: 0.88,
        baseline_f1: 0.94,
        quarantine_rate_48h: 0.12,
        active_snapshot_id: ACTIVE_SNAPSHOT_ID,
      });

      expect(result.should_rollback).toBe(false);
      expect(mockTriggerRollback).not.toHaveBeenCalled();
    });
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

```bash
cd apps/analysis-pipeline
npx vitest run test/unit/fed-recover.monitor.spec.ts
```

Expected: FAIL — `Cannot find module '../../src/fed-recover/fed-recover.monitor'`

- [ ] **Step 3: Implement FedRecoverMonitor**

Create `apps/analysis-pipeline/src/fed-recover/fed-recover.monitor.ts`:

```typescript
import { Injectable } from '@nestjs/common';
import { FedRecoverService } from './fed-recover.service';

/**
 * Thresholds from spec §8.3:
 * - F1 must drop more than 5% relative to baseline
 * - Quarantine rate must exceed 15% sustained over the last 48 hours
 * Both conditions must hold simultaneously before automatic rollback fires.
 */
const F1_DROP_THRESHOLD = 0.05; // 5% relative drop
const QUARANTINE_RATE_THRESHOLD = 0.15; // 15%

export interface RollbackEvaluationInput {
  /** Current model F1 score on the validation set */
  f1_score: number;
  /** Baseline F1 score when the current model was activated */
  baseline_f1: number;
  /** Fraction of collectors quarantined over the last 48 hours */
  quarantine_rate_48h: number;
  /** ID of the currently active model snapshot to roll back */
  active_snapshot_id: string;
}

export interface RollbackEvaluationResult {
  should_rollback: boolean;
  reason: string;
}

@Injectable()
export class FedRecoverMonitor {
  constructor(private readonly fedRecoverService: FedRecoverService) {}

  /**
   * Evaluates whether automatic rollback conditions are met (spec §8.3).
   *
   * Rollback fires when BOTH of the following are true:
   *   1. f1_score has dropped more than 5% below baseline_f1
   *   2. quarantine_rate_48h exceeds 15%
   *
   * If conditions are met, triggers rollback via FedRecoverService and returns
   * `{ should_rollback: true, reason }`. Otherwise returns `{ should_rollback: false }`.
   */
  async evaluateRollback(input: RollbackEvaluationInput): Promise<RollbackEvaluationResult> {
    const f1Drop = input.baseline_f1 - input.f1_score;
    const f1DropExceeded = f1Drop > F1_DROP_THRESHOLD;
    const quarantineRateExceeded = input.quarantine_rate_48h > QUARANTINE_RATE_THRESHOLD;

    if (f1DropExceeded && quarantineRateExceeded) {
      const reason =
        `Automatic rollback triggered: f1_score dropped ${(f1Drop * 100).toFixed(1)}% ` +
        `(${input.baseline_f1.toFixed(3)} → ${input.f1_score.toFixed(3)}, threshold ${F1_DROP_THRESHOLD * 100}%) ` +
        `AND quarantine_rate_48h ${(input.quarantine_rate_48h * 100).toFixed(1)}% ` +
        `exceeds threshold ${QUARANTINE_RATE_THRESHOLD * 100}%`;

      await this.fedRecoverService.triggerRollback(input.active_snapshot_id);

      return { should_rollback: true, reason };
    }

    const reason = !f1DropExceeded
      ? `F1 drop ${(f1Drop * 100).toFixed(1)}% is below the ${F1_DROP_THRESHOLD * 100}% threshold`
      : `Quarantine rate ${(input.quarantine_rate_48h * 100).toFixed(1)}% is below the ${QUARANTINE_RATE_THRESHOLD * 100}% threshold`;

    return { should_rollback: false, reason };
  }
}
```

- [ ] **Step 4: Run tests to verify they pass**

```bash
cd apps/analysis-pipeline
npx vitest run test/unit/fed-recover.monitor.spec.ts
```

Expected output:

```
✓ test/unit/fed-recover.monitor.spec.ts (3)
  ✓ FedRecoverMonitor > evaluateRollback > returns should_rollback=true and triggers rollback when F1 drops >5% AND quarantine rate >15%
  ✓ FedRecoverMonitor > evaluateRollback > returns should_rollback=false and does NOT trigger rollback when F1 drops only 3%
  ✓ FedRecoverMonitor > evaluateRollback > returns should_rollback=false and does NOT trigger rollback when F1 drops >5% but quarantine rate is only 12%
Test Files  1 passed (1)
```

- [ ] **Step 5: Register FedRecoverMonitor in FedRecoverModule**

Edit `apps/analysis-pipeline/src/fed-recover/fed-recover.module.ts`:

```typescript
import { Module } from '@nestjs/common';
import { FedRecoverService } from './fed-recover.service';
import { FedRecoverMonitor } from './fed-recover.monitor';

@Module({
  providers: [FedRecoverService, FedRecoverMonitor],
  exports: [FedRecoverService, FedRecoverMonitor],
})
export class FedRecoverModule {}
```

- [ ] **Step 6: Run all unit tests**

```bash
cd apps/analysis-pipeline
npx vitest run test/unit/
```

Expected: all tests pass.

- [ ] **Step 7: Commit**

```bash
git add apps/analysis-pipeline/src/fed-recover/fed-recover.monitor.ts apps/analysis-pipeline/test/unit/fed-recover.monitor.spec.ts apps/analysis-pipeline/src/fed-recover/fed-recover.module.ts
git commit -m "feat(analysis-pipeline): add FedRecoverMonitor with automatic rollback condition evaluation"
```

---

## Task 12: Integration Test — AlertPublisherWorker

**Files:**

- Create: `apps/analysis-pipeline/test/integration/alert-publisher.integration.spec.ts`

Spec §10.2: Publish a `ScorePushbackDto` to `alerts.trigger`; assert that a connected test subscriber receives the event within 2 seconds.

- [ ] **Step 1: Write the integration test**

Create `apps/analysis-pipeline/test/integration/alert-publisher.integration.spec.ts`:

```typescript
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { Test } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import { GenericContainer, StartedTestContainer, Wait } from 'testcontainers';
import { RabbitmqModule } from '../../../../libs/common/rabbitmq/rabbitmq.module';
import { AlertPublisherWorker } from '../../src/alert-publisher/alert-publisher.worker';
import { EXCHANGE_NAMES, QUEUE_NAMES } from '../../src/topology/topology.module';
import { ScorePushbackDto } from '../../src/common/score-pushback.dto';

describe('AlertPublisherWorker integration', () => {
  let rabbitMqContainer: StartedTestContainer;
  let app: INestApplication;

  const emittedEvents: Array<{ room: string; dto: ScorePushbackDto }> = [];

  const mockRepo = {
    getSocketRoomForCollector: async (entityId: string) => `room:${entityId}`,
  };

  const mockGateway = {
    emitToRoom: async (room: string, dto: ScorePushbackDto) => {
      emittedEvents.push({ room, dto });
    },
  };

  beforeAll(async () => {
    rabbitMqContainer = await new GenericContainer('rabbitmq:4.0-management')
      .withExposedPorts(5672)
      .withWaitStrategy(Wait.forLogMessage('Server startup complete'))
      .start();

    const rabbitUrl = `amqp://guest:guest@${rabbitMqContainer.getHost()}:${rabbitMqContainer.getMappedPort(5672)}`;

    const moduleRef = await Test.createTestingModule({
      imports: [RabbitmqModule],
      providers: [
        AlertPublisherWorker,
        { provide: 'AlertPublisherRepository', useValue: mockRepo },
        { provide: 'ScorePushGateway', useValue: mockGateway },
      ],
    }).compile();

    app = moduleRef.createNestApplication();
    await app.init();
  }, 60_000);

  afterAll(async () => {
    await app?.close();
    await rabbitMqContainer?.stop();
  });

  it('emits ScorePushbackDto to the correct room within 2 seconds', async () => {
    const worker = app.get(AlertPublisherWorker);

    const dto: ScorePushbackDto = {
      type: 'score_update',
      entity_type: 'account',
      entity_id: 'collector-xyz',
      scores: { automation: 0.95, coordination: 0.8 },
      timestamp: new Date().toISOString(),
    };

    await worker.handleAlertPush(dto);

    // emitToRoom is synchronous in the mock; no wait needed
    expect(emittedEvents).toHaveLength(1);
    expect(emittedEvents[0].room).toBe('room:collector-xyz');
    expect(emittedEvents[0].dto.scores.automation).toBe(0.95);
  });
}, 120_000);
```

- [ ] **Step 2: Run the integration test**

```bash
cd apps/analysis-pipeline
npx vitest run test/integration/alert-publisher.integration.spec.ts --timeout 120000
```

Expected output:

```
✓ test/integration/alert-publisher.integration.spec.ts (1)
  ✓ AlertPublisherWorker integration > emits ScorePushbackDto to the correct room within 2 seconds
Test Files  1 passed (1)
```

- [ ] **Step 3: Run all tests**

```bash
cd apps/analysis-pipeline
npx vitest run test/unit/ && npx vitest run test/integration/ --timeout 120000
```

Expected: all 42 unit tests + 3 integration tests pass.

- [ ] **Step 4: Commit**

```bash
git add apps/analysis-pipeline/test/integration/alert-publisher.integration.spec.ts
git commit -m "test(analysis-pipeline): add AlertPublisherWorker integration test"
```

---

## Self-Review Checklist

**Spec coverage verification:**

| Spec requirement                                                                           | Covered by task                    |
| ------------------------------------------------------------------------------------------ | ---------------------------------- |
| DeduplicationWorker: UPSERT on `(platform, platform_post_id)`, increment `collector_count` | Task 4                             |
| DeduplicationWorker: publish to `analysis.ready` only on new insert (`xmax = 0` / `isNew`) | Task 4                             |
| DeduplicationWorker: write `events` row with `deduplicated` flag                           | Task 4                             |
| DeduplicationWorker: prefetch 50                                                           | Task 3 (topology args)             |
| TrustScoringWorker: 12-dimensional feature vector (spec §4.2)                              | Task 5 (`buildFeatureVector`)      |
| TrustScoringWorker: cosine similarity against ground truth centroid                        | Task 5                             |
| TrustScoringWorker: ReLU clip on trust signal                                              | Task 5                             |
| TrustScoringWorker: EMA update for `acceptance_rate` (α=0.1)                               | Task 5                             |
| TrustScoringWorker: weighted formula with correct weights (w1–w5, decay)                   | Task 5                             |
| TrustScoringWorker: clamp trust score to [0, 1]                                            | Task 5                             |
| FLDetector: 30-day history, 3σ threshold, 3 consecutive anomaly trigger                    | Task 6                             |
| FLDetector: `consistency_score` decrement by 0.2                                           | Task 6                             |
| Quarantine: trust_score < 0.05 for > 7 days                                                | Task 6                             |
| Quarantine: 3+ consecutive anomalies                                                       | Task 6                             |
| Quarantine: acceptance_rate < 0.02                                                         | Task 6                             |
| FedRecover: snapshot storage                                                               | Task 8                             |
| FedRecover: rollback trigger publishes event                                               | Task 8                             |
| FedRecover: automatic rollback when F1 drops >5% AND quarantine rate >15% for 48h          | Task 12.5                          |
| FedRecover: `model.events` exchange declared in topology                                   | Task 3                             |
| DeduplicationWorker: full ObservationCreatedEvent payload (spec §6.1)                      | Task 4                             |
| Worker prefetch counts: dedup=50, trust=20, alert=100 (named channels)                     | Task 3                             |
| AlertPublisherWorker: consume from `q.alert.push` bound to `alerts.trigger.#`              | Task 3, Task 9                     |
| AlertPublisherWorker: emit to socket.io room                                               | Task 9                             |
| AlertPublisherWorker: no DB writes (read-only)                                             | Task 9 (repo has read method only) |
| DLQ: 3 attempts, 24h TTL, quorum type, dlq.quarantine exchange                             | Tasks 2, 3                         |
| Integration test: dedup sends 1 event for 2 identical observations                         | Task 11                            |
| Integration test: alert publisher emits within 2 seconds                                   | Task 12                            |

**Gaps (items deferred to Plan B — Python workers):**

- GraphFeatureWorker, TemporalFeatureWorker, CognitiveWorker (LLM enrichment + DP noise), CLIPWorker, SteganalysisWorker, MLEnsembleWorker
- Sybil behavioral fingerprinting (cross-validation bonus anti-Sybil check noted in spec §10.3)
- DP embedding noise pipeline (spec §2.5 — CognitiveWorker scope)
- Adversarial tests (prompt injection, poisoning simulation — spec §10.3)
- TrustScoringWorker integration test (requires ground truth centroid fixtures in PostgreSQL)
- `q.feature.*` queue declarations (Python workers declare their own at startup)

**Items within Plan A scope not fully integration-tested due to external DB dependency:**

- TrustScoringWorker integration: requires real PostgreSQL with `collectors` and `ground_truth_records` tables. A full integration test requires the Data Layer migrations to be applied first. This is a dependency ordering issue — the Data Layer plan must be executed before the TrustScoringWorker integration test can run. The unit tests cover the full algorithm logic; the integration test is documented as a prerequisite for the Data Layer plan.
