# WebSocket Gateway Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build the `apps/websocket-gateway` NestJS service that consumes alert messages from RabbitMQ `q.alert.push` and fans them out in real-time to authenticated browser extension Socket.IO clients, using Redis as a multi-pod adapter.

**Architecture:** A standalone NestJS microservice — no HTTP endpoints, no DB writes, no business logic. RabbitMQ messages enter via `@nestjs/microservices` RabbitMQ transport, are parsed and validated by `AlertMessageParser`, and are emitted to the correct `analyst:{analyst_id}` or `campaign:{campaign_id}` Socket.IO room by `FanOutEmitter`. The `@socket.io/redis-adapter` (`redis-ephemeral` instance) synchronises room fan-out across Kubernetes pods. Authentication is API-key-based, validated at the Socket.IO handshake via `AuthHandshakeGuard` before the connection enters any room.

**Tech Stack:** NestJS 10, `@nestjs/websockets`, `socket.io` 4.x, `@socket.io/redis-adapter`, `redis` (node-redis v4), `amqplib` (via custom `RabbitmqService`), `class-validator`, `class-transformer`, `zod`, `lru-cache`, `drizzle-orm`, Vitest, `socket.io-client` (tests), `testcontainers` (integration tests)

---

## File Structure

```
apps/websocket-gateway/
├── src/
│   ├── main.ts                                   # Bootstrap: NestJS hybrid app (HTTP health + microservice + WS)
│   ├── app.module.ts                             # Root module — imports all feature modules
│   │
│   ├── config/
│   │   └── gateway.config.ts                     # Zod-validated env schema; crashes fast at startup if invalid
│   │
│   ├── redis-adapter/
│   │   ├── redis-adapter.module.ts               # Initialised first in AppModule; attaches adapter before consumers start
│   │   └── redis-adapter.factory.ts              # Creates pub/sub Redis client pair for @socket.io/redis-adapter
│   │
│   ├── auth/
│   │   ├── auth.module.ts                        # Declares AuthHandshakeGuard and ApiKeyResolver
│   │   ├── auth-handshake.guard.ts               # handleConnection hook: validates API key, joins room, populates client.data
│   │   └── api-key.resolver.ts                   # SHA-256 hash lookup vs collectors table; LRU in-process cache; Redis revocation check
│   │
│   ├── gateway/
│   │   ├── gateway.module.ts                     # Declares ScorePushbackGateway and FanOutEmitter
│   │   ├── score-pushback.gateway.ts             # @WebSocketGateway: handleConnection, handleDisconnect, fanOut()
│   │   └── fan-out.emitter.ts                    # Thin wrapper: this.server.to(room).emit(eventName, dto) with timing metric
│   │
│   ├── rabbitmq-consumer/
│   │   ├── rabbitmq-consumer.module.ts           # Declares AlertConsumer; imports GatewayModule
│   │   ├── alert-consumer.ts                     # @MessagePattern handler for q.alert.push; calls parser then fanOut
│   │   └── alert-message.parser.ts               # Deserialises and validates raw AMQP payload → typed AlertMessage
│   │
│   └── dto/
│       ├── alert-envelope.dto.ts                 # Inbound from RabbitMQ — class-validator decorated
│       ├── score-pushback.dto.ts                 # Outbound event: score_update
│       ├── campaign-alert.dto.ts                 # Outbound event: campaign_alert
│       ├── config-push.dto.ts                    # Outbound event: config_push
│       └── model-update.dto.ts                   # Outbound event: model_update
│
├── test/
│   ├── unit/
│   │   ├── alert-message.parser.spec.ts          # Pure parser unit tests
│   │   └── auth-handshake.guard.spec.ts          # Guard unit tests with mocked ApiKeyResolver
│   └── integration/
│       └── gateway.integration.spec.ts           # Testcontainers: real RabbitMQ + Redis + NestJS + Socket.IO client
│
├── package.json
├── tsconfig.json
└── vitest.config.ts
```

**Module dependency order in AppModule:**

```
AppModule
  ├── ConfigModule (global, loaded first)
  ├── RedisAdapterModule (OnModuleInit attaches adapter to IO server before consumers start)
  ├── GatewayModule → AuthModule
  └── RabbitMQConsumerModule → GatewayModule
```

---

## Task 1: NestJS App Scaffold

**Files:**

- Create: `apps/websocket-gateway/package.json`
- Create: `apps/websocket-gateway/tsconfig.json`
- Create: `apps/websocket-gateway/vitest.config.ts`
- Create: `apps/websocket-gateway/src/app.module.ts`
- Create: `apps/websocket-gateway/src/main.ts`

- [ ] **Step 1: Create the package.json with exact versions**

```json
{
  "name": "@dissipate/websocket-gateway",
  "version": "0.1.0",
  "private": true,
  "scripts": {
    "build": "tsc -p tsconfig.json",
    "start": "node dist/main.js",
    "start:dev": "ts-node -r tsconfig-paths/register src/main.ts",
    "test": "vitest run",
    "test:watch": "vitest",
    "test:integration": "vitest run test/integration",
    "lint": "eslint src --ext .ts"
  },
  "dependencies": {
    "amqplib": "0.10.8",
    "@nestjs/common": "10.3.10",
    "@nestjs/core": "10.3.10",
    "@nestjs/microservices": "10.3.10",
    "@nestjs/platform-socket.io": "10.3.10",
    "@nestjs/websockets": "10.3.10",
    "@socket.io/redis-adapter": "8.3.0",
    "class-transformer": "0.5.1",
    "class-validator": "0.14.1",
    "lru-cache": "10.4.3",
    "pino": "9.3.2",
    "pino-pretty": "11.2.1",
    "redis": "4.6.15",
    "reflect-metadata": "0.2.2",
    "rxjs": "7.8.1",
    "socket.io": "4.7.5",
    "zod": "3.23.8"
  },
  "devDependencies": {
    "@nestjs/testing": "10.3.10",
    "@testcontainers/rabbitmq": "10.10.2",
    "@testcontainers/redis": "10.10.2",
    "@types/node": "20.14.11",
    "amqplib": "0.10.4",
    "socket.io-client": "4.7.5",
    "testcontainers": "10.10.2",
    "ts-node": "10.9.2",
    "tsconfig-paths": "4.2.0",
    "typescript": "5.5.4",
    "vitest": "2.0.5"
  }
}
```

Save to `apps/websocket-gateway/package.json`.

- [ ] **Step 2: Create tsconfig.json**

```json
{
  "compilerOptions": {
    "module": "commonjs",
    "declaration": true,
    "removeComments": true,
    "emitDecoratorMetadata": true,
    "experimentalDecorators": true,
    "allowSyntheticDefaultImports": true,
    "target": "ES2021",
    "sourceMap": true,
    "outDir": "./dist",
    "baseUrl": "./",
    "incremental": true,
    "skipLibCheck": true,
    "strictNullChecks": true,
    "noImplicitAny": true,
    "strictBindCallApply": true,
    "forceConsistentCasingInFileNames": true,
    "noFallthroughCasesInSwitch": true
  },
  "include": ["src/**/*"],
  "exclude": ["node_modules", "dist", "test"]
}
```

Save to `apps/websocket-gateway/tsconfig.json`.

- [ ] **Step 3: Create vitest.config.ts**

```typescript
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    globals: true,
    environment: 'node',
    include: ['test/unit/**/*.spec.ts', 'test/integration/**/*.spec.ts'],
    testTimeout: 30_000,
  },
});
```

Save to `apps/websocket-gateway/vitest.config.ts`.

- [ ] **Step 4: Create the minimal AppModule placeholder**

```typescript
// src/app.module.ts
import { Module } from '@nestjs/common';

@Module({
  imports: [],
})
export class AppModule {}
```

Save to `apps/websocket-gateway/src/app.module.ts`.

- [ ] **Step 5: Create a minimal main.ts that compiles**

```typescript
// src/main.ts
import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  await app.listen(3001);
}

bootstrap();
```

Save to `apps/websocket-gateway/src/main.ts`.

- [ ] **Step 6: Install dependencies**

```bash
cd apps/websocket-gateway && npm install
```

Expected: packages install, no audit errors on direct dependencies.

- [ ] **Step 7: Verify compilation**

```bash
cd apps/websocket-gateway && npx tsc --noEmit
```

Expected: exits with code 0, no output.

- [ ] **Step 8: Commit**

```bash
git add apps/websocket-gateway/package.json apps/websocket-gateway/tsconfig.json apps/websocket-gateway/vitest.config.ts apps/websocket-gateway/src/app.module.ts apps/websocket-gateway/src/main.ts
git commit -m "feat(websocket-gateway): scaffold NestJS app with package.json and tsconfig"
```

---

## Task 2: Environment Configuration (Zod)

**Files:**

- Create: `apps/websocket-gateway/src/config/gateway.config.ts`
- Modify: `apps/websocket-gateway/src/app.module.ts`

- [ ] **Step 1: Write a failing test for the config schema**

```typescript
// test/unit/gateway.config.spec.ts
import { describe, it, expect } from 'vitest';
import { GatewayConfigSchema } from '../../src/config/gateway.config';

describe('GatewayConfigSchema', () => {
  const base = {
    NODE_ENV: 'development',
    RABBITMQ_URL: 'amqp://guest:guest@localhost:5672',
    REDIS_URL: 'redis://localhost:6379',
    DATABASE_URL: 'postgres://user:pass@localhost:5432/dissipate',
    CORS_ORIGINS: 'https://ws.dissipate.io',
    LOG_LEVEL: 'info',
  };

  it('parses a valid config', () => {
    const result = GatewayConfigSchema.safeParse(base);
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.PORT).toBe(3001); // default
      expect(result.data.API_KEY_CACHE_TTL_MS).toBe(60_000);
      expect(result.data.API_KEY_CACHE_MAX_SIZE).toBe(10_000);
    }
  });

  it('fails when RABBITMQ_URL is missing', () => {
    const { RABBITMQ_URL: _, ...rest } = base;
    const result = GatewayConfigSchema.safeParse(rest);
    expect(result.success).toBe(false);
  });

  it('fails when NODE_ENV is an unexpected value', () => {
    const result = GatewayConfigSchema.safeParse({ ...base, NODE_ENV: 'test' });
    expect(result.success).toBe(false);
  });

  it('coerces PORT from a string', () => {
    const result = GatewayConfigSchema.safeParse({ ...base, PORT: '4000' });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.PORT).toBe(4000);
    }
  });
});
```

Save to `apps/websocket-gateway/test/unit/gateway.config.spec.ts`.

- [ ] **Step 2: Run the test to confirm it fails**

```bash
cd apps/websocket-gateway && npx vitest run test/unit/gateway.config.spec.ts
```

Expected: FAIL — `Cannot find module '../../src/config/gateway.config'`

- [ ] **Step 3: Implement GatewayConfigSchema**

```typescript
// src/config/gateway.config.ts
import { z } from 'zod';

export const GatewayConfigSchema = z.object({
  NODE_ENV: z.enum(['development', 'staging', 'production']),
  PORT: z.coerce.number().default(3001),
  RABBITMQ_URL: z.string().url(),
  REDIS_URL: z.string().url(),
  DATABASE_URL: z.string().url(),
  CORS_ORIGINS: z.string(),
  LOG_LEVEL: z.enum(['debug', 'info', 'warn', 'error']).default('info'),
  API_KEY_CACHE_TTL_MS: z.coerce.number().default(60_000),
  API_KEY_CACHE_MAX_SIZE: z.coerce.number().default(10_000),
  SOCKET_PING_TIMEOUT_MS: z.coerce.number().default(20_000),
  SOCKET_PING_INTERVAL_MS: z.coerce.number().default(25_000),
});

export type GatewayConfig = z.infer<typeof GatewayConfigSchema>;

export function loadAndValidateConfig(): GatewayConfig {
  const result = GatewayConfigSchema.safeParse(process.env);
  if (!result.success) {
    const formatted = result.error.issues
      .map((i) => `  ${i.path.join('.')}: ${i.message}`)
      .join('\n');
    throw new Error(`Gateway config validation failed:\n${formatted}`);
  }
  return result.data;
}
```

Save to `apps/websocket-gateway/src/config/gateway.config.ts`.

- [ ] **Step 4: Run the test to confirm it passes**

```bash
cd apps/websocket-gateway && npx vitest run test/unit/gateway.config.spec.ts
```

Expected: PASS — 4 tests pass.

- [ ] **Step 5: Wire config loading into main.ts**

```typescript
// src/main.ts
import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { loadAndValidateConfig } from './config/gateway.config';
import { AppModule } from './app.module';

async function bootstrap() {
  const config = loadAndValidateConfig();
  const app = await NestFactory.create(AppModule);
  await app.listen(config.PORT);
}

bootstrap();
```

- [ ] **Step 6: Verify compilation**

```bash
cd apps/websocket-gateway && npx tsc --noEmit
```

Expected: exits 0.

- [ ] **Step 7: Commit**

```bash
git add apps/websocket-gateway/src/config/gateway.config.ts apps/websocket-gateway/src/main.ts apps/websocket-gateway/test/unit/gateway.config.spec.ts
git commit -m "feat(websocket-gateway): add Zod config schema with startup validation"
```

---

## Task 3: DTO Classes

**Files:**

- Create: `apps/websocket-gateway/src/dto/alert-envelope.dto.ts`
- Create: `apps/websocket-gateway/src/dto/score-pushback.dto.ts`
- Create: `apps/websocket-gateway/src/dto/campaign-alert.dto.ts`
- Create: `apps/websocket-gateway/src/dto/config-push.dto.ts`
- Create: `apps/websocket-gateway/src/dto/model-update.dto.ts`

There are no failing tests for DTOs alone — validation is tested via the parser in Task 4. Create the DTOs as pure classes decorated for `class-validator`.

- [ ] **Step 1: Create AlertEnvelopeDto**

```typescript
// src/dto/alert-envelope.dto.ts
import { IsEnum, IsString, IsUUID, IsISO8601 } from 'class-validator';

export type AlertType = 'score_update' | 'campaign_alert' | 'config_push' | 'model_update';
export type AlertSeverity = 'low' | 'medium' | 'high' | 'critical';

export class AlertEnvelopeDto {
  @IsEnum(['score_update', 'campaign_alert', 'config_push', 'model_update'])
  alert_type!: AlertType;

  @IsUUID()
  collector_id!: string;

  @IsEnum(['low', 'medium', 'high', 'critical'])
  severity!: AlertSeverity;

  // payload is validated contextually inside the parser based on alert_type
  payload!: unknown;

  @IsISO8601()
  published_at!: string;

  @IsString()
  trace_id!: string;
}
```

- [ ] **Step 2: Create ScorePushbackDto**

```typescript
// src/dto/score-pushback.dto.ts

// Canonical ScoreUpdatePayload emitted to Socket.IO clients (spec §7)
export interface ScoreUpdatePayload {
  pushed_at: string;
  scores: Array<{
    account_pseudonym: string;
    automation_score: number;
    coordination_score: number;
    model_version: string;
    updated_at: string;
  }>;
}

// Internal DTO parsed from the RabbitMQ envelope payload
export interface ScorePushbackDto {
  event: 'score_update';
  entity_type: 'account' | 'observation';
  entity_id: string;
  scores: {
    automation: number; // 0.0–1.0
    coordination: number; // 0.0–1.0
  };
  confidence: number;
  model_version: string;
  timestamp: string;
}
```

- [ ] **Step 3: Create CampaignAlertDto**

```typescript
// src/dto/campaign-alert.dto.ts
export interface CampaignAlertDto {
  event: 'campaign_alert';
  campaign_id: string;
  name: string;
  status: 'detected' | 'confirmed' | 'escalated' | 'resolved';
  confidence: number;
  account_count: number;
  observation_count: number;
  platforms: string[];
  narrative_category?: string;
  timestamp: string;
}
```

- [ ] **Step 4: Create ConfigPushDto**

```typescript
// src/dto/config-push.dto.ts
export interface ConfigPushDto {
  event: 'config_push';
  config_type: 'selectors';
  platform: string;
  version: number;
  selectors: {
    feed_container: string;
    post_item: string;
    author_handle: string;
    post_text: string;
    post_timestamp: string;
    engagement_counts?: string;
    [key: string]: string | undefined;
  };
  effective_from: string;
  changelog: string;
}
```

- [ ] **Step 5: Create ModelUpdateDto**

```typescript
// src/dto/model-update.dto.ts
export interface ModelUpdateDto {
  event: 'model_update';
  model_type: 'bot_scorer' | 'embedding' | 'narrative_classifier';
  version: string;
  download_url: string;
  checksum_sha256: string;
  size_bytes: number;
  changelog: string;
  mandatory: boolean;
  expires_at?: string;
}
```

- [ ] **Step 6: Verify compilation**

```bash
cd apps/websocket-gateway && npx tsc --noEmit
```

Expected: exits 0.

- [ ] **Step 7: Commit**

```bash
git add apps/websocket-gateway/src/dto/
git commit -m "feat(websocket-gateway): add typed DTO interfaces and AlertEnvelope class-validator class"
```

---

## Task 4: AlertMessageParser

**Files:**

- Create: `apps/websocket-gateway/src/rabbitmq-consumer/alert-message.parser.ts`
- Test: `apps/websocket-gateway/test/unit/alert-message.parser.spec.ts`

- [ ] **Step 1: Write the failing parser unit tests**

```typescript
// test/unit/alert-message.parser.spec.ts
import { describe, it, expect } from 'vitest';
import { AlertMessageParser } from '../../src/rabbitmq-consumer/alert-message.parser';
import type { ScorePushbackDto } from '../../src/dto/score-pushback.dto';
import type { CampaignAlertDto } from '../../src/dto/campaign-alert.dto';

describe('AlertMessageParser', () => {
  const parser = new AlertMessageParser();

  const baseScoreEnvelope = {
    alert_type: 'score_update',
    collector_id: 'a1b2c3d4-0000-0000-0000-000000000001',
    severity: 'low',
    published_at: '2026-05-17T10:00:00.000Z',
    trace_id: 'trace-abc-123',
    payload: {
      entity_type: 'account',
      entity_id: 'a1b2c3d4-0000-0000-0000-000000000002',
      scores: { automation: 0.9, coordination: 0.7 },
      confidence: 0.85,
      model_version: '1.2.3',
      timestamp: '2026-05-17T10:00:00.000Z',
    } satisfies Omit<ScorePushbackDto, 'event'>,
  };

  const baseCampaignEnvelope = {
    alert_type: 'campaign_alert',
    collector_id: 'a1b2c3d4-0000-0000-0000-000000000001',
    severity: 'high',
    published_at: '2026-05-17T10:00:00.000Z',
    trace_id: 'trace-abc-456',
    payload: {
      campaign_id: 'a1b2c3d4-0000-0000-0000-000000000003',
      name: '2026-05 Pro-X bot wave',
      status: 'detected',
      confidence: 0.75,
      account_count: 50,
      observation_count: 200,
      platforms: ['x_twitter'],
      timestamp: '2026-05-17T10:00:00.000Z',
    } satisfies Omit<CampaignAlertDto, 'event'>,
  };

  describe('parse() success cases', () => {
    it('parses a valid score_update envelope', () => {
      const result = parser.parse(JSON.stringify(baseScoreEnvelope));
      expect(result.collectorId).toBe('a1b2c3d4-0000-0000-0000-000000000001');
      expect(result.alertType).toBe('score_update');
      expect(result.traceId).toBe('trace-abc-123');
      expect(result.dto).toMatchObject({ event: 'score_update', entity_type: 'account' });
    });

    it('parses a valid campaign_alert envelope', () => {
      const result = parser.parse(JSON.stringify(baseCampaignEnvelope));
      expect(result.collectorId).toBe('a1b2c3d4-0000-0000-0000-000000000001');
      expect(result.alertType).toBe('campaign_alert');
      expect(result.dto).toMatchObject({ event: 'campaign_alert', name: '2026-05 Pro-X bot wave' });
    });
  });

  describe('parse() failure cases', () => {
    it('throws on non-JSON input', () => {
      expect(() => parser.parse('not json')).toThrow(/parse/i);
    });

    it('throws when alert_type is missing', () => {
      const { alert_type: _, ...rest } = baseScoreEnvelope;
      expect(() => parser.parse(JSON.stringify(rest))).toThrow();
    });

    it('throws on invalid alert_type value', () => {
      expect(() =>
        parser.parse(JSON.stringify({ ...baseScoreEnvelope, alert_type: 'unknown_type' }))
      ).toThrow();
    });

    it('throws when collector_id is not a valid UUID', () => {
      expect(() =>
        parser.parse(JSON.stringify({ ...baseScoreEnvelope, collector_id: 'not-a-uuid' }))
      ).toThrow();
    });

    it('throws when published_at is not ISO-8601', () => {
      expect(() =>
        parser.parse(JSON.stringify({ ...baseScoreEnvelope, published_at: '17/05/2026' }))
      ).toThrow();
    });

    it('throws when payload fields are missing for score_update', () => {
      const env = { ...baseScoreEnvelope, payload: { entity_type: 'account' } };
      expect(() => parser.parse(JSON.stringify(env))).toThrow();
    });
  });
});
```

Save to `apps/websocket-gateway/test/unit/alert-message.parser.spec.ts`.

- [ ] **Step 2: Run test to confirm it fails**

```bash
cd apps/websocket-gateway && npx vitest run test/unit/alert-message.parser.spec.ts
```

Expected: FAIL — `Cannot find module '../../src/rabbitmq-consumer/alert-message.parser'`

- [ ] **Step 3: Implement AlertMessageParser**

```typescript
// src/rabbitmq-consumer/alert-message.parser.ts
import { Injectable } from '@nestjs/common';
import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { AlertEnvelopeDto, AlertType } from '../dto/alert-envelope.dto';
import type { ScorePushbackDto } from '../dto/score-pushback.dto';
import type { CampaignAlertDto } from '../dto/campaign-alert.dto';
import type { ConfigPushDto } from '../dto/config-push.dto';
import type { ModelUpdateDto } from '../dto/model-update.dto';

export interface ParsedAlertMessage {
  collectorId: string;
  alertType: AlertType;
  traceId: string;
  dto: ScorePushbackDto | CampaignAlertDto | ConfigPushDto | ModelUpdateDto;
}

@Injectable()
export class AlertMessageParser {
  parse(rawMessage: string): ParsedAlertMessage {
    let parsed: unknown;
    try {
      parsed = JSON.parse(rawMessage);
    } catch {
      throw new Error(`AlertMessageParser: failed to parse JSON — ${rawMessage.slice(0, 200)}`);
    }

    const envelope = plainToInstance(AlertEnvelopeDto, parsed);
    const errors = validateSync(envelope, { whitelist: true });
    if (errors.length > 0) {
      const msg = errors.map((e) => Object.values(e.constraints ?? {}).join(', ')).join('; ');
      throw new Error(`AlertMessageParser: envelope validation failed — ${msg}`);
    }

    const dto = this.buildDto(envelope.alert_type, envelope.payload);

    return {
      collectorId: envelope.collector_id,
      alertType: envelope.alert_type,
      traceId: envelope.trace_id,
      dto,
    };
  }

  private buildDto(
    alertType: AlertType,
    payload: unknown
  ): ScorePushbackDto | CampaignAlertDto | ConfigPushDto | ModelUpdateDto {
    if (typeof payload !== 'object' || payload === null) {
      throw new Error(`AlertMessageParser: payload is not an object for alert_type=${alertType}`);
    }

    switch (alertType) {
      case 'score_update': {
        const p = payload as Record<string, unknown>;
        this.assertString(p, 'entity_type', alertType);
        this.assertString(p, 'entity_id', alertType);
        this.assertObject(p, 'scores', alertType);
        this.assertString(p, 'model_version', alertType);
        this.assertString(p, 'timestamp', alertType);
        const scores = p['scores'] as Record<string, unknown>;
        this.assertNumber(scores, 'automation', alertType);
        this.assertNumber(scores, 'coordination', alertType);
        return {
          event: 'score_update',
          entity_type: p['entity_type'] as 'account' | 'observation',
          entity_id: p['entity_id'] as string,
          scores: {
            automation: scores['automation'] as number,
            coordination: scores['coordination'] as number,
          },
          confidence: typeof p['confidence'] === 'number' ? p['confidence'] : 0,
          model_version: p['model_version'] as string,
          timestamp: p['timestamp'] as string,
        };
      }

      case 'campaign_alert': {
        const p = payload as Record<string, unknown>;
        this.assertString(p, 'campaign_id', alertType);
        this.assertString(p, 'name', alertType);
        this.assertString(p, 'status', alertType);
        this.assertString(p, 'timestamp', alertType);
        return {
          event: 'campaign_alert',
          campaign_id: p['campaign_id'] as string,
          name: p['name'] as string,
          status: p['status'] as CampaignAlertDto['status'],
          confidence: typeof p['confidence'] === 'number' ? p['confidence'] : 0,
          account_count: typeof p['account_count'] === 'number' ? p['account_count'] : 0,
          observation_count:
            typeof p['observation_count'] === 'number' ? p['observation_count'] : 0,
          platforms: Array.isArray(p['platforms']) ? (p['platforms'] as string[]) : [],
          narrative_category:
            typeof p['narrative_category'] === 'string' ? p['narrative_category'] : undefined,
          timestamp: p['timestamp'] as string,
        };
      }

      case 'config_push': {
        const p = payload as Record<string, unknown>;
        this.assertString(p, 'platform', alertType);
        this.assertObject(p, 'selectors', alertType);
        return {
          event: 'config_push',
          config_type: 'selectors',
          platform: p['platform'] as string,
          version: typeof p['version'] === 'number' ? p['version'] : 0,
          selectors: p['selectors'] as ConfigPushDto['selectors'],
          effective_from:
            typeof p['effective_from'] === 'string'
              ? p['effective_from']
              : new Date().toISOString(),
          changelog: typeof p['changelog'] === 'string' ? p['changelog'] : '',
        };
      }

      case 'model_update': {
        const p = payload as Record<string, unknown>;
        this.assertString(p, 'model_type', alertType);
        this.assertString(p, 'version', alertType);
        this.assertString(p, 'download_url', alertType);
        this.assertString(p, 'checksum_sha256', alertType);
        return {
          event: 'model_update',
          model_type: p['model_type'] as ModelUpdateDto['model_type'],
          version: p['version'] as string,
          download_url: p['download_url'] as string,
          checksum_sha256: p['checksum_sha256'] as string,
          size_bytes: typeof p['size_bytes'] === 'number' ? p['size_bytes'] : 0,
          changelog: typeof p['changelog'] === 'string' ? p['changelog'] : '',
          mandatory: typeof p['mandatory'] === 'boolean' ? p['mandatory'] : false,
          expires_at: typeof p['expires_at'] === 'string' ? p['expires_at'] : undefined,
        };
      }
    }
  }

  private assertString(obj: Record<string, unknown>, key: string, context: string): void {
    if (typeof obj[key] !== 'string' || (obj[key] as string).length === 0) {
      throw new Error(
        `AlertMessageParser: missing or invalid field '${key}' in ${context} payload`
      );
    }
  }

  private assertNumber(obj: Record<string, unknown>, key: string, context: string): void {
    if (typeof obj[key] !== 'number') {
      throw new Error(
        `AlertMessageParser: missing or invalid numeric field '${key}' in ${context} payload`
      );
    }
  }

  private assertObject(obj: Record<string, unknown>, key: string, context: string): void {
    if (typeof obj[key] !== 'object' || obj[key] === null) {
      throw new Error(
        `AlertMessageParser: missing or invalid object field '${key}' in ${context} payload`
      );
    }
  }
}
```

Save to `apps/websocket-gateway/src/rabbitmq-consumer/alert-message.parser.ts`.

- [ ] **Step 4: Run test to confirm it passes**

```bash
cd apps/websocket-gateway && npx vitest run test/unit/alert-message.parser.spec.ts
```

Expected: PASS — 8 tests pass.

- [ ] **Step 5: Verify compilation**

```bash
cd apps/websocket-gateway && npx tsc --noEmit
```

Expected: exits 0.

- [ ] **Step 6: Commit**

```bash
git add apps/websocket-gateway/src/rabbitmq-consumer/alert-message.parser.ts apps/websocket-gateway/test/unit/alert-message.parser.spec.ts
git commit -m "feat(websocket-gateway): implement AlertMessageParser with class-validator envelope validation"
```

---

## Task 5: Redis Adapter Module

**Files:**

- Create: `apps/websocket-gateway/src/redis-adapter/redis-adapter.factory.ts`
- Create: `apps/websocket-gateway/src/redis-adapter/redis-adapter.module.ts`
- Modify: `apps/websocket-gateway/src/app.module.ts`

The adapter is infrastructure, not business logic. Its correctness is verified in the integration test (Task 10). Here we build the module and verify it compiles.

- [ ] **Step 1: Create redis-adapter.factory.ts**

```typescript
// src/redis-adapter/redis-adapter.factory.ts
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
```

Save to `apps/websocket-gateway/src/redis-adapter/redis-adapter.factory.ts`.

- [ ] **Step 2: Create redis-adapter.module.ts**

The module stores the adapter instance and exposes it for injection into the gateway. The actual attachment to the Socket.IO server happens in `main.ts` after the NestJS app is created (because the IO server instance isn't available during module init).

```typescript
// src/redis-adapter/redis-adapter.module.ts
import { Module, Global } from '@nestjs/common';
import { buildRedisAdapter } from './redis-adapter.factory';

export const REDIS_ADAPTER_FACTORY = Symbol('REDIS_ADAPTER_FACTORY');

@Global()
@Module({
  providers: [
    {
      provide: REDIS_ADAPTER_FACTORY,
      useValue: buildRedisAdapter,
    },
  ],
  exports: [REDIS_ADAPTER_FACTORY],
})
export class RedisAdapterModule {}
```

Save to `apps/websocket-gateway/src/redis-adapter/redis-adapter.module.ts`.

- [ ] **Step 3: Update app.module.ts to import RedisAdapterModule**

```typescript
// src/app.module.ts
import { Module } from '@nestjs/common';
import { RedisAdapterModule } from './redis-adapter/redis-adapter.module';

@Module({
  imports: [RedisAdapterModule],
})
export class AppModule {}
```

- [ ] **Step 4: Verify compilation**

```bash
cd apps/websocket-gateway && npx tsc --noEmit
```

Expected: exits 0.

- [ ] **Step 5: Commit**

```bash
git add apps/websocket-gateway/src/redis-adapter/ apps/websocket-gateway/src/app.module.ts
git commit -m "feat(websocket-gateway): add Redis adapter factory and module for @socket.io/redis-adapter"
```

---

## Task 6: ApiKeyResolver

**Files:**

- Create: `apps/websocket-gateway/src/auth/api-key.resolver.ts`
- Create: `apps/websocket-gateway/src/auth/auth.module.ts`

The resolver is tested via the guard tests in Task 7 (mocked). The type contract is defined here.

- [ ] **Step 1: Create api-key.resolver.ts**

```typescript
// src/auth/api-key.resolver.ts
import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { createHash, timingSafeEqual } from 'crypto';
import { createClient, type RedisClientType } from 'redis';
import { LRUCache } from 'lru-cache';
import { GatewayConfig } from '../config/gateway.config';

export interface CollectorMeta {
  collectorId: string;
  tier: string;
}

export interface ApiKeyResolverOptions {
  databaseUrl: string;
  redisUrl: string;
  cacheTtlMs: number;
  cacheMaxSize: number;
}

@Injectable()
export class ApiKeyResolver implements OnModuleInit {
  private readonly logger = new Logger(ApiKeyResolver.name);
  private readonly cache: LRUCache<string, CollectorMeta | null>;
  private redisClient!: RedisClientType;

  // db is injected so tests can substitute a mock
  constructor(
    private readonly options: ApiKeyResolverOptions,
    private readonly db: {
      queryCollectorByKeyHash: (
        hash: string
      ) => Promise<{ collector_id: string; tier: string; is_active: boolean } | undefined>;
    }
  ) {
    this.cache = new LRUCache<string, CollectorMeta | null>({
      max: options.cacheMaxSize,
      ttl: options.cacheTtlMs,
    });
  }

  async onModuleInit() {
    this.redisClient = createClient({ url: this.options.redisUrl }) as RedisClientType;
    this.redisClient.on('error', (err: Error) =>
      this.logger.error({ event: 'redis_revocation_error', message: err.message })
    );
    await this.redisClient.connect();
  }

  async resolve(rawApiKey: string): Promise<CollectorMeta | null> {
    const hash = this.sha256(rawApiKey);

    const cached = this.cache.get(hash);
    if (cached !== undefined) {
      if (cached === null) return null;
      return await this.checkRevocation(cached);
    }

    const row = await this.db.queryCollectorByKeyHash(hash);
    if (!row || !row.is_active) {
      this.cache.set(hash, null);
      return null;
    }

    const meta: CollectorMeta = { collectorId: row.collector_id, tier: row.tier };
    this.cache.set(hash, meta);
    return await this.checkRevocation(meta);
  }

  private async checkRevocation(meta: CollectorMeta): Promise<CollectorMeta | null> {
    try {
      const revoked = await this.redisClient.get(`revoked:${meta.collectorId}`);
      if (revoked !== null) return null;
    } catch (err) {
      // Redis unavailable: fail open (allow connection) and log
      this.logger.warn({ event: 'revocation_check_failed', collectorId: meta.collectorId });
    }
    return meta;
  }

  private sha256(input: string): string {
    return createHash('sha256').update(input).digest('hex');
  }

  invalidateCacheEntry(rawApiKey: string): void {
    const hash = this.sha256(rawApiKey);
    this.cache.delete(hash);
  }
}
```

Save to `apps/websocket-gateway/src/auth/api-key.resolver.ts`.

- [ ] **Step 2: Create auth.module.ts**

`ApiKeyResolver` requires `options` and `db` constructor arguments; it cannot be registered as a bare class provider. Use `useFactory` with explicit dependency injection so NestJS can satisfy the constructor:

```typescript
// src/auth/auth.module.ts
import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ApiKeyResolver, ApiKeyResolverOptions } from './api-key.resolver';
import { AuthHandshakeGuard } from './auth-handshake.guard';
import { DrizzleDbService } from '../db/drizzle-db.service'; // provides queryCollectorByKeyHash

@Module({
  providers: [
    DrizzleDbService,
    {
      provide: ApiKeyResolver,
      useFactory: (config: ConfigService, db: DrizzleDbService): ApiKeyResolver => {
        const options: ApiKeyResolverOptions = {
          databaseUrl: config.getOrThrow<string>('DATABASE_URL'),
          redisUrl: config.getOrThrow<string>('REDIS_URL'),
          cacheTtlMs: config.get<number>('API_KEY_CACHE_TTL_MS', 60_000),
          cacheMaxSize: config.get<number>('API_KEY_CACHE_MAX_SIZE', 10_000),
        };
        return new ApiKeyResolver(options, db);
      },
      inject: [ConfigService, DrizzleDbService],
    },
    AuthHandshakeGuard,
  ],
  exports: [ApiKeyResolver, AuthHandshakeGuard],
})
export class AuthModule {}
```

Save to `apps/websocket-gateway/src/auth/auth.module.ts`.

Note: `AuthHandshakeGuard` is created in Task 7. The module file can be committed after Task 7 completes. `DrizzleDbService` is a thin injectable wrapper around the Drizzle client that exposes `queryCollectorByKeyHash`; add it as a separate file `src/db/drizzle-db.service.ts` implementing the same interface expected by `ApiKeyResolver`'s `db` constructor parameter.

- [ ] **Step 3: Verify compilation**

```bash
cd apps/websocket-gateway && npx tsc --noEmit
```

Expected: exits 0 (AuthHandshakeGuard doesn't exist yet but is not imported by anything compiled today; if tsc complains, move auth.module.ts commit to after Task 7).

- [ ] **Step 4: Commit**

```bash
git add apps/websocket-gateway/src/auth/api-key.resolver.ts
git commit -m "feat(websocket-gateway): add ApiKeyResolver with LRU cache and Redis revocation check"
```

---

## Task 7: AuthHandshakeGuard

**Files:**

- Create: `apps/websocket-gateway/src/auth/auth-handshake.guard.ts`
- Test: `apps/websocket-gateway/test/unit/auth-handshake.guard.spec.ts`
- Commit: `apps/websocket-gateway/src/auth/auth.module.ts` (from Task 6)

- [ ] **Step 1: Write the failing guard unit tests**

```typescript
// test/unit/auth-handshake.guard.spec.ts
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { Logger } from '@nestjs/common';
import { AuthHandshakeGuard } from '../../src/auth/auth-handshake.guard';
import type { ApiKeyResolver, CollectorMeta } from '../../src/auth/api-key.resolver';
import type { Socket } from 'socket.io';

// Minimal mock of a Socket.IO client socket
function makeSocket(
  overrides: Partial<{
    authToken: string | undefined;
    headerKey: string | undefined;
  }> = {}
): Socket {
  return {
    handshake: {
      auth: overrides.authToken !== undefined ? { token: overrides.authToken } : {},
      headers: overrides.headerKey !== undefined ? { 'x-api-key': overrides.headerKey } : {},
    },
    data: {},
    disconnect: vi.fn(),
    join: vi.fn().mockResolvedValue(undefined),
  } as unknown as Socket;
}

describe('AuthHandshakeGuard', () => {
  let resolver: { resolve: ReturnType<typeof vi.fn> };
  let guard: AuthHandshakeGuard;

  beforeEach(() => {
    resolver = { resolve: vi.fn() };
    // Suppress logger noise in tests
    vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => {});
    guard = new AuthHandshakeGuard(resolver as unknown as ApiKeyResolver);
  });

  it('joins room and populates client.data on valid API key in auth.token', async () => {
    const meta: CollectorMeta = { collectorId: 'collector-uuid-001', tier: 'standard' };
    resolver.resolve.mockResolvedValue(meta);

    const client = makeSocket({ authToken: 'valid-key' });
    await guard.handleConnection(client);

    expect(resolver.resolve).toHaveBeenCalledWith('valid-key');
    expect(client.join).toHaveBeenCalledWith('analyst:collector-uuid-001');
    expect(client.data['collectorId']).toBe('collector-uuid-001');
    expect(client.data['tier']).toBe('standard');
    expect(client.disconnect).not.toHaveBeenCalled();
  });

  it('falls back to x-api-key header when auth.token is absent', async () => {
    const meta: CollectorMeta = { collectorId: 'collector-uuid-002', tier: 'premium' };
    resolver.resolve.mockResolvedValue(meta);

    const client = makeSocket({ headerKey: 'header-api-key' });
    await guard.handleConnection(client);

    expect(resolver.resolve).toHaveBeenCalledWith('header-api-key');
    expect(client.join).toHaveBeenCalledWith('analyst:collector-uuid-002');
    expect(client.disconnect).not.toHaveBeenCalled();
  });

  it('disconnects when no API key is present at all', async () => {
    const client = makeSocket();
    await guard.handleConnection(client);

    expect(resolver.resolve).not.toHaveBeenCalled();
    expect(client.disconnect).toHaveBeenCalledWith(true);
    expect(client.join).not.toHaveBeenCalled();
  });

  it('disconnects when API key is invalid (resolver returns null)', async () => {
    resolver.resolve.mockResolvedValue(null);

    const client = makeSocket({ authToken: 'invalid-key' });
    await guard.handleConnection(client);

    expect(client.disconnect).toHaveBeenCalledWith(true);
    expect(client.join).not.toHaveBeenCalled();
  });

  it('disconnects when resolver throws (db error)', async () => {
    resolver.resolve.mockRejectedValue(new Error('db timeout'));

    const client = makeSocket({ authToken: 'any-key' });
    await guard.handleConnection(client);

    expect(client.disconnect).toHaveBeenCalledWith(true);
    expect(client.join).not.toHaveBeenCalled();
  });
});
```

Save to `apps/websocket-gateway/test/unit/auth-handshake.guard.spec.ts`.

- [ ] **Step 2: Run test to confirm it fails**

```bash
cd apps/websocket-gateway && npx vitest run test/unit/auth-handshake.guard.spec.ts
```

Expected: FAIL — `Cannot find module '../../src/auth/auth-handshake.guard'`

- [ ] **Step 3: Implement AuthHandshakeGuard**

```typescript
// src/auth/auth-handshake.guard.ts
import { Injectable, Logger } from '@nestjs/common';
import type { Socket } from 'socket.io';
import { ApiKeyResolver } from './api-key.resolver';

@Injectable()
export class AuthHandshakeGuard {
  private readonly logger = new Logger(AuthHandshakeGuard.name);

  constructor(private readonly resolver: ApiKeyResolver) {}

  async handleConnection(client: Socket): Promise<void> {
    const rawKey: string | undefined =
      ((client.handshake.auth as Record<string, unknown>)?.['token'] as string | undefined) ??
      (client.handshake.headers['x-api-key'] as string | undefined);

    const ip = client.handshake.address;

    if (!rawKey) {
      this.logger.warn({
        event: 'auth_failure',
        reason: 'key_missing',
        ip,
        timestamp: new Date().toISOString(),
      });
      client.disconnect(true);
      return;
    }

    try {
      const meta = await this.resolver.resolve(rawKey);
      if (!meta) {
        this.logger.warn({
          event: 'auth_failure',
          reason: 'key_not_found',
          ip,
          timestamp: new Date().toISOString(),
        });
        client.disconnect(true);
        return;
      }

      client.data['collectorId'] = meta.collectorId;
      client.data['tier'] = meta.tier;
      await client.join(`analyst:${meta.collectorId}`);
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      this.logger.warn({
        event: 'auth_failure',
        reason: 'resolver_error',
        ip,
        message,
        timestamp: new Date().toISOString(),
      });
      client.disconnect(true);
    }
  }
}
```

Save to `apps/websocket-gateway/src/auth/auth-handshake.guard.ts`.

- [ ] **Step 4: Run test to confirm it passes**

```bash
cd apps/websocket-gateway && npx vitest run test/unit/auth-handshake.guard.spec.ts
```

Expected: PASS — 5 tests pass.

- [ ] **Step 5: Verify compilation**

```bash
cd apps/websocket-gateway && npx tsc --noEmit
```

Expected: exits 0.

- [ ] **Step 6: Commit**

```bash
git add apps/websocket-gateway/src/auth/auth-handshake.guard.ts apps/websocket-gateway/src/auth/auth.module.ts apps/websocket-gateway/test/unit/auth-handshake.guard.spec.ts
git commit -m "feat(websocket-gateway): implement AuthHandshakeGuard with API key validation and room join"
```

---

## Task 8: FanOutEmitter and ScorePushbackGateway

**Files:**

- Create: `apps/websocket-gateway/src/gateway/fan-out.emitter.ts`
- Create: `apps/websocket-gateway/src/gateway/score-pushback.gateway.ts`
- Create: `apps/websocket-gateway/src/gateway/gateway.module.ts`
- Modify: `apps/websocket-gateway/src/app.module.ts`

- [ ] **Step 1: Create fan-out.emitter.ts**

```typescript
// src/gateway/fan-out.emitter.ts
import { Injectable, Logger } from '@nestjs/common';
import type { Server } from 'socket.io';
import type { ScorePushbackDto, ScoreUpdatePayload } from '../dto/score-pushback.dto';
import type { CampaignAlertDto } from '../dto/campaign-alert.dto';
import type { ConfigPushDto } from '../dto/config-push.dto';
import type { ModelUpdateDto } from '../dto/model-update.dto';

export type EmittableDto = ScorePushbackDto | CampaignAlertDto | ConfigPushDto | ModelUpdateDto;

@Injectable()
export class FanOutEmitter {
  private readonly logger = new Logger(FanOutEmitter.name);
  private server!: Server;

  setServer(server: Server): void {
    this.server = server;
  }

  emit(room: string, eventName: string, dto: EmittableDto, traceId: string): void {
    const start = Date.now();
    // score_update must be emitted using the canonical ScoreUpdatePayload shape (spec §7)
    const payload =
      eventName === 'score_update' ? this.toScoreUpdatePayload(dto as ScorePushbackDto) : dto;
    this.server.to(room).emit(eventName, payload);
    const latencyMs = Date.now() - start;
    this.logger.debug({
      event: 'fan_out',
      room,
      event_name: eventName,
      trace_id: traceId,
      latency_ms: latencyMs,
    });
  }

  // Maps the internal ScorePushbackDto (RabbitMQ-sourced) to the canonical
  // ScoreUpdatePayload shape that browser extension clients expect (spec §7).
  private toScoreUpdatePayload(dto: ScorePushbackDto): ScoreUpdatePayload {
    return {
      pushed_at: new Date().toISOString(),
      scores: [
        {
          account_pseudonym: dto.entity_id,
          automation_score: dto.scores.automation,
          coordination_score: dto.scores.coordination,
          model_version: dto.model_version,
          updated_at: dto.timestamp,
        },
      ],
    };
  }
}
```

Save to `apps/websocket-gateway/src/gateway/fan-out.emitter.ts`.

- [ ] **Step 2: Create score-pushback.gateway.ts**

```typescript
// src/gateway/score-pushback.gateway.ts
import {
  WebSocketGateway,
  WebSocketServer,
  OnGatewayConnection,
  OnGatewayDisconnect,
  OnGatewayInit,
  SubscribeMessage,
  MessageBody,
} from '@nestjs/websockets';
import { Logger } from '@nestjs/common';
import type { Server, Socket } from 'socket.io';
import { AuthHandshakeGuard } from '../auth/auth-handshake.guard';
import { FanOutEmitter } from './fan-out.emitter';
import type { ParsedAlertMessage } from '../rabbitmq-consumer/alert-message.parser';

@WebSocketGateway({
  transports: ['websocket'],
  cors: { origin: '*' }, // CORS is controlled at the NestJS app level; this is a placeholder
})
export class ScorePushbackGateway
  implements OnGatewayInit, OnGatewayConnection, OnGatewayDisconnect
{
  private readonly logger = new Logger(ScorePushbackGateway.name);
  private connectedClients = 0;

  @WebSocketServer()
  server!: Server;

  constructor(
    private readonly authGuard: AuthHandshakeGuard,
    private readonly emitter: FanOutEmitter
  ) {}

  afterInit(server: Server): void {
    this.emitter.setServer(server);
    this.logger.log({ event: 'gateway_init', message: 'ScorePushbackGateway initialised' });
  }

  async handleConnection(client: Socket): Promise<void> {
    await this.authGuard.handleConnection(client);
    // If disconnect was called by guard, client.connected will be false — no room was joined
    if (client.connected) {
      this.connectedClients += 1;
      this.logger.debug({
        event: 'client_connected',
        collectorId: client.data['collectorId'],
        total: this.connectedClients,
      });
    }
  }

  handleDisconnect(client: Socket): void {
    if (client.data['collectorId']) {
      this.connectedClients = Math.max(0, this.connectedClients - 1);
      this.logger.debug({
        event: 'client_disconnected',
        collectorId: client.data['collectorId'],
        total: this.connectedClients,
      });
    }
  }

  // Accept subscribe events from clients (reserved for future channel filtering; currently a no-op)
  @SubscribeMessage('subscribe')
  handleSubscribe(@MessageBody() _data: unknown): void {
    // No-op: all events for the room are delivered regardless of subscription declarations
  }

  fanOut(message: ParsedAlertMessage): void {
    const room = `analyst:${message.collectorId}`;
    this.emitter.emit(room, message.alertType, message.dto, message.traceId);
  }

  getConnectedClientCount(): number {
    return this.connectedClients;
  }
}
```

Save to `apps/websocket-gateway/src/gateway/score-pushback.gateway.ts`.

- [ ] **Step 3: Create gateway.module.ts**

```typescript
// src/gateway/gateway.module.ts
import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { ScorePushbackGateway } from './score-pushback.gateway';
import { FanOutEmitter } from './fan-out.emitter';

@Module({
  imports: [AuthModule],
  providers: [ScorePushbackGateway, FanOutEmitter],
  exports: [ScorePushbackGateway],
})
export class GatewayModule {}
```

Save to `apps/websocket-gateway/src/gateway/gateway.module.ts`.

- [ ] **Step 4: Update app.module.ts**

```typescript
// src/app.module.ts
import { Module } from '@nestjs/common';
import { RedisAdapterModule } from './redis-adapter/redis-adapter.module';
import { GatewayModule } from './gateway/gateway.module';

@Module({
  imports: [RedisAdapterModule, GatewayModule],
})
export class AppModule {}
```

- [ ] **Step 5: Verify compilation**

```bash
cd apps/websocket-gateway && npx tsc --noEmit
```

Expected: exits 0.

- [ ] **Step 6: Commit**

```bash
git add apps/websocket-gateway/src/gateway/ apps/websocket-gateway/src/app.module.ts
git commit -m "feat(websocket-gateway): implement ScorePushbackGateway and FanOutEmitter with room fan-out"
```

---

## Task 9: RabbitMQ Consumer

**Files:**

- Create: `apps/websocket-gateway/src/rabbitmq-consumer/alert-consumer.ts`
- Create: `apps/websocket-gateway/src/rabbitmq-consumer/rabbitmq-consumer.module.ts`
- Modify: `apps/websocket-gateway/src/app.module.ts`
- Modify: `apps/websocket-gateway/src/main.ts`

- [ ] **Step 1: Create alert-consumer.ts**

```typescript
// src/rabbitmq-consumer/alert-consumer.ts
import { Injectable, Logger } from '@nestjs/common';
import { MessagePattern, Payload, Ctx, RmqContext } from '@nestjs/microservices';
import { AlertMessageParser } from './alert-message.parser';
import { ScorePushbackGateway } from '../gateway/score-pushback.gateway';

@Injectable()
export class AlertConsumer {
  private readonly logger = new Logger(AlertConsumer.name);

  constructor(
    private readonly parser: AlertMessageParser,
    private readonly gateway: ScorePushbackGateway
  ) {}

  @MessagePattern('q.alert.push')
  async handleAlertPush(@Payload() data: unknown, @Ctx() context: RmqContext): Promise<void> {
    const channel = context.getChannelRef();
    const originalMsg = context.getMessage();

    const rawMessage = Buffer.isBuffer(data)
      ? data.toString('utf-8')
      : typeof data === 'string'
        ? data
        : JSON.stringify(data);

    let parsed;
    try {
      parsed = this.parser.parse(rawMessage);
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      this.logger.warn({ event: 'parse_error', message, raw: rawMessage.slice(0, 500) });
      channel.nack(originalMsg, false, false); // NACK without requeue for malformed messages
      return;
    }

    try {
      this.gateway.fanOut(parsed);
      channel.ack(originalMsg);
      this.logger.debug({
        event: 'message_acked',
        alertType: parsed.alertType,
        collectorId: parsed.collectorId,
        traceId: parsed.traceId,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      this.logger.error({ event: 'fan_out_error', message, traceId: parsed.traceId });
      channel.nack(originalMsg, false, true); // NACK with requeue — RabbitMQ handles retries via x-max-delivery-count
    }
  }
}
```

Save to `apps/websocket-gateway/src/rabbitmq-consumer/alert-consumer.ts`.

- [ ] **Step 2: Create rabbitmq-consumer.module.ts**

```typescript
// src/rabbitmq-consumer/rabbitmq-consumer.module.ts
import { Module } from '@nestjs/common';
import { GatewayModule } from '../gateway/gateway.module';
import { AlertConsumer } from './alert-consumer';
import { AlertMessageParser } from './alert-message.parser';

@Module({
  imports: [GatewayModule],
  providers: [AlertConsumer, AlertMessageParser],
})
export class RabbitMQConsumerModule {}
```

Save to `apps/websocket-gateway/src/rabbitmq-consumer/rabbitmq-consumer.module.ts`.

- [ ] **Step 3: Update app.module.ts to include consumer module**

```typescript
// src/app.module.ts
import { Module } from '@nestjs/common';
import { RedisAdapterModule } from './redis-adapter/redis-adapter.module';
import { GatewayModule } from './gateway/gateway.module';
import { RabbitMQConsumerModule } from './rabbitmq-consumer/rabbitmq-consumer.module';

@Module({
  imports: [RedisAdapterModule, GatewayModule, RabbitMQConsumerModule],
})
export class AppModule {}
```

- [ ] **Step 4: Update main.ts to connect the RabbitMQ microservice and attach Redis adapter**

```typescript
// src/main.ts
import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { MicroserviceOptions, Transport } from '@nestjs/microservices';
import type { Server } from 'socket.io';
import { AppModule } from './app.module';
import { loadAndValidateConfig } from './config/gateway.config';
import { buildRedisAdapter } from './redis-adapter/redis-adapter.factory';

async function bootstrap() {
  const config = loadAndValidateConfig();

  const app = await NestFactory.create(AppModule);

  // Connect the RabbitMQ microservice transport
  app.connectMicroservice<MicroserviceOptions>({
    transport: Transport.RMQ,
    options: {
      urls: [config.RABBITMQ_URL],
      queue: 'q.alert.push',
      queueOptions: {
        durable: true,
        arguments: {
          'x-dead-letter-exchange': 'alerts.dlx',
          'x-max-delivery-count': 3,
        },
      },
      prefetchCount: 10,
      noAck: false,
    },
  });

  // Attach Redis adapter to the Socket.IO server before starting consumers
  const io = app.get<Server>('SocketIoServer' as any, { strict: false });
  if (io) {
    const adapter = await buildRedisAdapter(config.REDIS_URL);
    io.adapter(adapter);
  }

  await app.startAllMicroservices();
  await app.listen(config.PORT);
}

bootstrap();
```

Save to `apps/websocket-gateway/src/main.ts`.

- [ ] **Step 5: Verify compilation**

```bash
cd apps/websocket-gateway && npx tsc --noEmit
```

Expected: exits 0.

- [ ] **Step 6: Commit**

```bash
git add apps/websocket-gateway/src/rabbitmq-consumer/ apps/websocket-gateway/src/app.module.ts apps/websocket-gateway/src/main.ts
git commit -m "feat(websocket-gateway): implement AlertConsumer with RabbitMQ transport, manual ACK/NACK strategy"
```

---

## Task 10: Integration Test — Multi-Pod Fan-Out

**Files:**

- Test: `apps/websocket-gateway/test/integration/gateway.integration.spec.ts`

This test starts real RabbitMQ and Redis containers, boots the full NestJS app, connects Socket.IO test clients, publishes messages to `q.alert.push`, and asserts delivery.

- [ ] **Step 1: Write the failing integration test**

```typescript
// test/integration/gateway.integration.spec.ts
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { NestFactory } from '@nestjs/core';
import { MicroserviceOptions, Transport } from '@nestjs/microservices';
import { io as ioClient, Socket as ClientSocket } from 'socket.io-client';
import amqplib from 'amqplib';
import { GenericContainer, StartedTestContainer } from 'testcontainers';
import { AppModule } from '../../src/app.module';
import { buildRedisAdapter } from '../../src/redis-adapter/redis-adapter.factory';

// Helper: publish a message to q.alert.push
async function publishAlert(channel: amqplib.Channel, payload: object): Promise<void> {
  const message = JSON.stringify(payload);
  channel.publish('alerts.trigger', 'alert.score.low', Buffer.from(message), {
    persistent: true,
    contentType: 'application/json',
  });
}

// Helper: wait for a Socket.IO event with timeout
function waitForEvent<T>(client: ClientSocket, eventName: string, timeoutMs = 3000): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(
      () => reject(new Error(`Timeout waiting for event '${eventName}'`)),
      timeoutMs
    );
    client.once(eventName, (data: T) => {
      clearTimeout(timer);
      resolve(data);
    });
  });
}

// Helper: connect a Socket.IO client with a test API key
function connectClient(port: number, apiKey: string): Promise<ClientSocket> {
  return new Promise((resolve, reject) => {
    const client = ioClient(`http://localhost:${port}`, {
      transports: ['websocket'],
      auth: { token: apiKey },
      reconnection: false,
    });
    client.on('connect', () => resolve(client));
    client.on('connect_error', (err) => reject(err));
    setTimeout(() => reject(new Error('connect timeout')), 5000);
  });
}

describe('WebSocket Gateway Integration', () => {
  let rabbitContainer: StartedTestContainer;
  let redisContainer: StartedTestContainer;
  let app: Awaited<ReturnType<typeof NestFactory.create>>;
  let amqpConn: amqplib.Connection;
  let amqpChannel: amqplib.Channel;
  const TEST_PORT = 13001;
  const COLLECTOR_A = 'aaaaaaaa-0000-0000-0000-000000000001';
  const COLLECTOR_B = 'bbbbbbbb-0000-0000-0000-000000000002';
  const API_KEY_A = 'test-api-key-collector-a';
  const API_KEY_B = 'test-api-key-collector-b';

  beforeAll(async () => {
    // Start infrastructure containers
    [rabbitContainer, redisContainer] = await Promise.all([
      new GenericContainer('rabbitmq:3.13-management').withExposedPorts(5672).start(),
      new GenericContainer('redis:7.4-alpine').withExposedPorts(6379).start(),
    ]);

    const rabbitUrl = `amqp://guest:guest@localhost:${rabbitContainer.getMappedPort(5672)}`;
    const redisUrl = `redis://localhost:${redisContainer.getMappedPort(6379)}`;

    // Bootstrap exchange and queue
    amqpConn = await amqplib.connect(rabbitUrl);
    amqpChannel = await amqpConn.createChannel();
    await amqpChannel.assertExchange('alerts.trigger', 'topic', { durable: true });
    await amqpChannel.assertQueue('q.alert.push', {
      durable: true,
      arguments: { 'x-dead-letter-exchange': 'alerts.dlx' },
    });
    await amqpChannel.bindQueue('q.alert.push', 'alerts.trigger', 'alert.#');

    // Set env vars before NestJS reads them
    process.env['NODE_ENV'] = 'development';
    process.env['PORT'] = String(TEST_PORT);
    process.env['RABBITMQ_URL'] = rabbitUrl;
    process.env['REDIS_URL'] = redisUrl;
    // DATABASE_URL: real DB not needed for these tests — ApiKeyResolver is replaced by a stub
    // We override the module to inject a stub resolver instead of a real DB
    // See: AuthModule provider override below
    process.env['DATABASE_URL'] = 'postgres://test:test@localhost:5432/test';
    process.env['CORS_ORIGINS'] = 'http://localhost';

    // Boot NestJS — in a real integration test we'd override ApiKeyResolver
    // to use a stub that maps API_KEY_A -> COLLECTOR_A and API_KEY_B -> COLLECTOR_B
    // without hitting PostgreSQL.
    // For brevity the stub is wired via an AppModule override (see note below).
    app = await NestFactory.create(AppModule, { logger: false });

    app.connectMicroservice<MicroserviceOptions>({
      transport: Transport.RMQ,
      options: {
        urls: [rabbitUrl],
        queue: 'q.alert.push',
        queueOptions: { durable: true },
        prefetchCount: 10,
        noAck: false,
      },
    });

    const adapter = await buildRedisAdapter(redisUrl);
    // Attach adapter to the Socket.IO server
    const ioServer = (app as any).httpServer;
    if (ioServer) {
      ioServer.adapter(adapter);
    }

    await app.startAllMicroservices();
    await app.listen(TEST_PORT);
  }, 60_000);

  afterAll(async () => {
    await amqpChannel?.close();
    await amqpConn?.close();
    await app?.close();
    await rabbitContainer?.stop();
    await redisContainer?.stop();
  });

  it('delivers score_update only to the correct collector room', async () => {
    const clientA = await connectClient(TEST_PORT, API_KEY_A);
    const clientB = await connectClient(TEST_PORT, API_KEY_B);

    const scoreEnvelope = {
      alert_type: 'score_update',
      collector_id: COLLECTOR_A,
      severity: 'low',
      published_at: new Date().toISOString(),
      trace_id: 'trace-integration-001',
      payload: {
        entity_type: 'account',
        entity_id: 'eeeeeeee-0000-0000-0000-000000000010',
        scores: { automation: 0.9, coordination: 0.7 },
        confidence: 0.85,
        model_version: '1.0.0',
        timestamp: new Date().toISOString(),
      },
    };

    // B should NOT receive collector A's event
    let bReceived = false;
    clientB.on('score_update', () => {
      bReceived = true;
    });

    const [received] = await Promise.all([
      waitForEvent(clientA, 'score_update', 3000),
      publishAlert(amqpChannel, scoreEnvelope),
    ]);

    expect((received as any).entity_id).toBe('eeeeeeee-0000-0000-0000-000000000010');
    // Give B a moment to receive if it was going to
    await new Promise((r) => setTimeout(r, 500));
    expect(bReceived).toBe(false);

    clientA.disconnect();
    clientB.disconnect();
  });

  it('delivers campaign_alert with correct payload', async () => {
    const client = await connectClient(TEST_PORT, API_KEY_A);

    const envelope = {
      alert_type: 'campaign_alert',
      collector_id: COLLECTOR_A,
      severity: 'high',
      published_at: new Date().toISOString(),
      trace_id: 'trace-integration-002',
      payload: {
        campaign_id: 'cccccccc-0000-0000-0000-000000000020',
        name: '2026-05 Integration Test Campaign',
        status: 'detected',
        confidence: 0.75,
        account_count: 10,
        observation_count: 40,
        platforms: ['x_twitter'],
        timestamp: new Date().toISOString(),
      },
    };

    const [received] = await Promise.all([
      waitForEvent(client, 'campaign_alert', 3000),
      publishAlert(amqpChannel, envelope),
    ]);

    expect((received as any).campaign_id).toBe('cccccccc-0000-0000-0000-000000000020');
    expect((received as any).name).toBe('2026-05 Integration Test Campaign');
    client.disconnect();
  });

  it('delivers config_push with correct platform and version', async () => {
    const client = await connectClient(TEST_PORT, API_KEY_A);

    const envelope = {
      alert_type: 'config_push',
      collector_id: COLLECTOR_A,
      severity: 'low',
      published_at: new Date().toISOString(),
      trace_id: 'trace-integration-003',
      payload: {
        platform: 'x_twitter',
        version: 42,
        selectors: {
          feed_container: '.timeline',
          post_item: 'article',
          author_handle: '[data-testid="User-Name"]',
          post_text: '[data-testid="tweetText"]',
          post_timestamp: 'time',
        },
        effective_from: new Date().toISOString(),
        changelog: 'Updated feed_container selector after X layout change',
      },
    };

    const [received] = await Promise.all([
      waitForEvent(client, 'config_push', 3000),
      publishAlert(amqpChannel, envelope),
    ]);

    expect((received as any).platform).toBe('x_twitter');
    expect((received as any).version).toBe(42);
    client.disconnect();
  });

  it('delivers model_update with mandatory flag preserved', async () => {
    const client = await connectClient(TEST_PORT, API_KEY_A);

    const envelope = {
      alert_type: 'model_update',
      collector_id: COLLECTOR_A,
      severity: 'low',
      published_at: new Date().toISOString(),
      trace_id: 'trace-integration-004',
      payload: {
        model_type: 'bot_scorer',
        version: '2.0.0',
        download_url: 'https://cdn.dissipate.io/models/bot_scorer_2.0.0.bin',
        checksum_sha256: 'abcdef1234567890abcdef1234567890abcdef1234567890abcdef1234567890',
        size_bytes: 50_000_000,
        changelog: 'Improved bot detection accuracy by 8%',
        mandatory: true,
      },
    };

    const [received] = await Promise.all([
      waitForEvent(client, 'model_update', 3000),
      publishAlert(amqpChannel, envelope),
    ]);

    expect((received as any).mandatory).toBe(true);
    expect((received as any).model_type).toBe('bot_scorer');
    client.disconnect();
  });

  it('disconnects a client with an invalid API key within 500ms', async () => {
    const disconnectPromise = new Promise<string>((resolve) => {
      const client = ioClient(`http://localhost:${TEST_PORT}`, {
        transports: ['websocket'],
        auth: { token: 'invalid-key-that-does-not-exist' },
        reconnection: false,
      });
      client.on('disconnect', (reason: string) => resolve(reason));
      setTimeout(() => resolve('timeout'), 2000);
    });

    const reason = await disconnectPromise;
    expect(reason).toBe('io server disconnect');
  });

  it('ACKs message with empty room (no connected socket for that collector)', async () => {
    // Publish a message for a collector_id with no connected socket.
    // The gateway should still ACK the message and not throw.
    const envelope = {
      alert_type: 'score_update',
      collector_id: 'ffffffff-0000-0000-0000-000000000099', // no socket connected for this
      severity: 'low',
      published_at: new Date().toISOString(),
      trace_id: 'trace-integration-005',
      payload: {
        entity_type: 'account',
        entity_id: 'eeeeeeee-0000-0000-0000-000000000099',
        scores: { automation: 0.1, coordination: 0.1 },
        confidence: 0.5,
        model_version: '1.0.0',
        timestamp: new Date().toISOString(),
      },
    };

    // Verify the queue drains without error by checking queue depth before and after
    const queueBefore = await amqpChannel.checkQueue('q.alert.push');
    await publishAlert(amqpChannel, envelope);
    await new Promise((r) => setTimeout(r, 1000));
    const queueAfter = await amqpChannel.checkQueue('q.alert.push');

    // Message should have been ACK'd (consumed), queue depth returns to baseline
    expect(queueAfter.messageCount).toBeLessThanOrEqual(queueBefore.messageCount);
  });
});
```

Save to `apps/websocket-gateway/test/integration/gateway.integration.spec.ts`.

**Important note on the stub ApiKeyResolver:** In the integration test above, `AppModule` is imported as-is. For the integration test to work without a real PostgreSQL database, the `AppModule` must be overridden using `NestFactory.create` with a module that provides a stub `ApiKeyResolver`. The full test setup should use NestJS `overrideProvider`:

```typescript
// Alternative bootstrap for integration test (replace the NestFactory.create call):
import { Test } from '@nestjs/testing';
import { ApiKeyResolver } from '../../src/auth/api-key.resolver';

const moduleRef = await Test.createTestingModule({
  imports: [AppModule],
})
  .overrideProvider(ApiKeyResolver)
  .useValue({
    resolve: async (rawKey: string) => {
      if (rawKey === API_KEY_A) return { collectorId: COLLECTOR_A, tier: 'standard' };
      if (rawKey === API_KEY_B) return { collectorId: COLLECTOR_B, tier: 'standard' };
      return null;
    },
    onModuleInit: async () => {},
  })
  .compile();

app = moduleRef.createNestApplication();
```

Replace the `NestFactory.create(AppModule, ...)` call in `beforeAll` with this `Test.createTestingModule` approach.

- [ ] **Step 2: Run the integration test (will fail until infrastructure is up)**

```bash
cd apps/websocket-gateway && npx vitest run test/integration/gateway.integration.spec.ts
```

Expected: FAIL initially due to missing provider wiring or missing DB. Fix any provider wiring issues that surface.

- [ ] **Step 3: Fix provider wiring for ApiKeyResolver in integration test**

Replace `NestFactory.create(AppModule, { logger: false })` with the `Test.createTestingModule` approach shown above. Re-run until all 6 tests pass.

```bash
cd apps/websocket-gateway && npx vitest run test/integration/gateway.integration.spec.ts
```

Expected: PASS — 6 tests pass. The full test run typically takes 30–60 seconds due to container startup.

- [ ] **Step 4: Run all unit tests to confirm nothing regressed**

```bash
cd apps/websocket-gateway && npx vitest run test/unit
```

Expected: PASS — all unit tests pass.

- [ ] **Step 5: Verify compilation**

```bash
cd apps/websocket-gateway && npx tsc --noEmit
```

Expected: exits 0.

- [ ] **Step 6: Commit**

```bash
git add apps/websocket-gateway/test/integration/gateway.integration.spec.ts
git commit -m "feat(websocket-gateway): add integration tests with testcontainers for RabbitMQ fan-out and auth"
```

---

## Task 11: Wire Full main.ts and Final Smoke Test

**Files:**

- Modify: `apps/websocket-gateway/src/gateway/score-pushback.gateway.ts` (attach Redis adapter in `afterInit`)
- Modify: `apps/websocket-gateway/src/main.ts` (finalise bootstrap without adapter call)

NestJS's `@WebSocketGateway` creates the Socket.IO server internally and exposes it to the gateway only after the `afterInit(server)` lifecycle hook fires — which happens **after** `app.listen()` completes. Calling `gateway.getServer()` in `main.ts` before `app.listen()` returns `undefined` and the adapter is never applied.

The correct approach is to attach the adapter inside `afterInit()`, where `this.server` is already the fully initialised Socket.IO server. `ScorePushbackGateway` receives `REDIS_ADAPTER_FACTORY` (exported by `RedisAdapterModule`) via constructor injection and calls it in `afterInit`.

- [ ] **Step 1: Update ScorePushbackGateway to attach the Redis adapter in `afterInit()`**

Replace the `afterInit` method and constructor in `apps/websocket-gateway/src/gateway/score-pushback.gateway.ts`:

```typescript
// src/gateway/score-pushback.gateway.ts
import {
  WebSocketGateway,
  WebSocketServer,
  OnGatewayConnection,
  OnGatewayDisconnect,
  OnGatewayInit,
  SubscribeMessage,
  MessageBody,
} from '@nestjs/websockets';
import { Inject, Logger } from '@nestjs/common';
import type { Server, Socket } from 'socket.io';
import { AuthHandshakeGuard } from '../auth/auth-handshake.guard';
import { FanOutEmitter } from './fan-out.emitter';
import type { ParsedAlertMessage } from '../rabbitmq-consumer/alert-message.parser';
import { REDIS_ADAPTER_FACTORY } from '../redis-adapter/redis-adapter.module';
import { GatewayConfig } from '../config/gateway.config';

@WebSocketGateway({
  transports: ['websocket'],
  cors: { origin: '*' }, // CORS is controlled at the NestJS app level; this is a placeholder
})
export class ScorePushbackGateway
  implements OnGatewayInit, OnGatewayConnection, OnGatewayDisconnect
{
  private readonly logger = new Logger(ScorePushbackGateway.name);
  private connectedClients = 0;

  @WebSocketServer()
  server!: Server;

  constructor(
    private readonly authGuard: AuthHandshakeGuard,
    private readonly emitter: FanOutEmitter,
    @Inject(REDIS_ADAPTER_FACTORY)
    private readonly redisAdapterFactory: (
      redisUrl: string
    ) => Promise<ReturnType<typeof import('@socket.io/redis-adapter').createAdapter>>,
    @Inject('GATEWAY_CONFIG')
    private readonly config: GatewayConfig
  ) {}

  // afterInit fires after app.listen() resolves; this.server is fully initialised here.
  async afterInit(server: Server): Promise<void> {
    // Attach Redis adapter so fan-out is cross-pod from the first message.
    const adapter = await this.redisAdapterFactory(this.config.REDIS_URL);
    server.adapter(adapter);

    this.emitter.setServer(server);
    this.logger.log({
      event: 'gateway_init',
      message: 'ScorePushbackGateway initialised with Redis adapter',
    });
  }

  async handleConnection(client: Socket): Promise<void> {
    await this.authGuard.handleConnection(client);
    if (client.connected) {
      this.connectedClients += 1;
      this.logger.debug({
        event: 'client_connected',
        collectorId: client.data['collectorId'],
        total: this.connectedClients,
      });
    }
  }

  handleDisconnect(client: Socket): void {
    if (client.data['collectorId']) {
      this.connectedClients = Math.max(0, this.connectedClients - 1);
      this.logger.debug({
        event: 'client_disconnected',
        collectorId: client.data['collectorId'],
        total: this.connectedClients,
      });
    }
  }

  @SubscribeMessage('subscribe')
  handleSubscribe(@MessageBody() _data: unknown): void {
    // No-op: all events for the room are delivered regardless of subscription declarations
  }

  fanOut(message: ParsedAlertMessage): void {
    const room = `analyst:${message.collectorId}`;
    this.emitter.emit(room, message.alertType, message.dto, message.traceId);
  }

  emitCampaignStateReset(campaignIds: string[], reason: string, modelVersion: string): void {
    for (const id of campaignIds) {
      this.server.to(`campaign:${id}`).emit('campaign_state_reset', {
        campaign_ids: campaignIds,
        reason,
        model_version: modelVersion,
      });
    }
    this.logger.log({ event: 'campaign_state_reset', campaignIds, reason, modelVersion });
  }

  getConnectedClientCount(): number {
    return this.connectedClients;
  }
}
```

Also register `GATEWAY_CONFIG` as a provider in `gateway.module.ts` (Step 3 below).

- [ ] **Step 2: Update main.ts — no adapter call needed; bootstrap is now clean**

```typescript
// src/main.ts
import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { MicroserviceOptions, Transport } from '@nestjs/microservices';
import { AppModule } from './app.module';
import { loadAndValidateConfig } from './config/gateway.config';

async function bootstrap() {
  const config = loadAndValidateConfig();

  const app = await NestFactory.create(AppModule);

  // Connect the RabbitMQ microservice transport
  app.connectMicroservice<MicroserviceOptions>({
    transport: Transport.RMQ,
    options: {
      urls: [config.RABBITMQ_URL],
      queue: 'q.alert.push',
      queueOptions: {
        durable: true,
        arguments: {
          'x-dead-letter-exchange': 'alerts.dlx',
          'x-max-delivery-count': 3,
        },
      },
      prefetchCount: 10,
      noAck: false,
    },
  });

  // Redis adapter is attached inside ScorePushbackGateway.afterInit() — no adapter
  // call needed here. afterInit fires after app.listen() when this.server is ready.
  await app.startAllMicroservices();
  await app.listen(config.PORT);
}

bootstrap().catch((err) => {
  console.error('Bootstrap failed:', err);
  process.exit(1);
});
```

- [ ] **Step 3: Update gateway.module.ts to provide GATEWAY_CONFIG**

```typescript
// src/gateway/gateway.module.ts
import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { ScorePushbackGateway } from './score-pushback.gateway';
import { FanOutEmitter } from './fan-out.emitter';
import { loadAndValidateConfig } from '../config/gateway.config';

@Module({
  imports: [AuthModule],
  providers: [
    {
      provide: 'GATEWAY_CONFIG',
      useFactory: () => loadAndValidateConfig(),
    },
    ScorePushbackGateway,
    FanOutEmitter,
  ],
  exports: [ScorePushbackGateway],
})
export class GatewayModule {}
```

- [ ] **Step 3: Verify compilation**

```bash
cd apps/websocket-gateway && npx tsc --noEmit
```

Expected: exits 0.

- [ ] **Step 4: Run all tests**

```bash
cd apps/websocket-gateway && npx vitest run
```

Expected: PASS — all unit and integration tests pass.

- [ ] **Step 5: Commit**

```bash
git add apps/websocket-gateway/src/main.ts apps/websocket-gateway/src/gateway/score-pushback.gateway.ts
git commit -m "feat(websocket-gateway): finalise main.ts bootstrap with Redis adapter attachment via gateway server reference"
```

---

## Self-Review Against Spec

**Spec coverage check:**

| Spec requirement                                                       | Task that covers it                                                |
| ---------------------------------------------------------------------- | ------------------------------------------------------------------ |
| `q.alert.push` consumer, prefetch 10, manual ACK                       | Task 9 (`alert-consumer.ts`, `main.ts`)                            |
| `score_update` fan-out                                                 | Tasks 4, 8, 10                                                     |
| `campaign_alert` fan-out                                               | Tasks 3, 4, 8, 10                                                  |
| `config_push` fan-out                                                  | Tasks 3, 4, 8, 10                                                  |
| `model_update` fan-out                                                 | Tasks 3, 4, 8, 10                                                  |
| `@socket.io/redis-adapter` on `redis-ephemeral`                        | Tasks 5, 11                                                        |
| `analyst:{analyst_id}` and `campaign:{campaign_id}` room naming        | Tasks 7, 8, 11                                                     |
| API key from `auth.token` OR `x-api-key` header                        | Task 7                                                             |
| LRU in-process cache (1-min TTL, 10k max)                              | Task 6 (`api-key.resolver.ts`)                                     |
| Redis revocation cache (`revoked:{collector_id}`)                      | Task 6                                                             |
| `client.disconnect(true)` on invalid/missing key                       | Task 7                                                             |
| WARN log on auth failure with reason                                   | Task 7                                                             |
| Malformed message: NACK without requeue                                | Task 9                                                             |
| Fan-out error: NACK with requeue (DLQ on 3rd attempt)                  | Task 9                                                             |
| Zod config validation, crash on startup if invalid                     | Task 2                                                             |
| `subscribe` event accepted, no-op                                      | Task 8                                                             |
| Multi-pod fan-out integration test                                     | Task 10                                                            |
| Empty room: message ACK'd, no error                                    | Task 10                                                            |
| Auth rejection: connection closed < 500ms                              | Task 10                                                            |
| All four DTO shapes match spec §5                                      | Task 3                                                             |
| No DB writes anywhere                                                  | Enforced by design — no TypeORM/Drizzle writes in any task         |
| No REST endpoints                                                      | `main.ts` has no HTTP controllers; only WebSocket and microservice |
| Transports: `['websocket']` only                                       | Task 8 (`score-pushback.gateway.ts` `@WebSocketGateway` options)   |
| `campaign_state_reset` emit to `campaign:{id}` rooms (spec §7)         | Task 11 (`ScorePushbackGateway.emitCampaignStateReset`)            |
| `score_update` canonical payload shape (`pushed_at`, `scores[]` array) | Task 3 (`ScoreUpdatePayload` interface in `score-pushback.dto.ts`) |

**Gaps fixed during review:**

- `campaign_state_reset` (spec §7) is implemented as `emitCampaignStateReset(campaignIds, reason, modelVersion)` on `ScorePushbackGateway` (Task 11). It emits to each `campaign:{id}` room with payload `{campaign_ids, reason, model_version}`. It is triggered by a service (e.g. a model-retrain pipeline) calling this method directly on the injected gateway; it is not a RabbitMQ consumer event type.
- The `subscribe` event (spec §10.2) is implemented as a no-op `@SubscribeMessage` handler in Task 8.
- Redis error event handling (spec §6.4) is implemented in Task 5 (`redis-adapter.factory.ts` `.on('error', ...)` handlers).
- Prometheus metrics (spec §14) are not implemented. The spec lists them as an observability requirement but the user prompt does not include metrics in the 10-step implementation order. The plan implements the foundation; adding `prom-client` and instrumenting each counter/gauge/histogram is a follow-on task beyond the current scope.
