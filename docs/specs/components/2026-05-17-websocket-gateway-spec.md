# WebSocket Gateway — Component Specification

**Date**: 2026-05-17
**Status**: Implementation-Ready
**Component**: `apps/websocket-gateway`
**Platform**: NestJS (TypeScript), Socket.IO, RabbitMQ, Redis

---

## 1. Purpose & Responsibilities

The WebSocket Gateway has a single job: consume alert messages from RabbitMQ's `q.alert.push` queue and fan them out to the correct authenticated Socket.IO room so that browser extension clients receive real-time score and campaign updates.

### What it does

- Authenticates browser extension Socket.IO connections at handshake time using API keys
- Assigns each authenticated connection to a Socket.IO room keyed on `collector_id`
- Consumes messages from `q.alert.push` (durable, fed by the `alerts.trigger` exchange)
- Parses each message, determines the target `collector_id`, and emits the appropriate typed event to that room
- Uses `@socket.io/redis-adapter` so that room fan-out works across multiple gateway pods

### What it explicitly does NOT do

- No business logic — it does not score, classify, deduplicate, or analyse anything
- No database writes — it never touches PostgreSQL
- No state persistence — it does not write to Redis for business purposes; Redis is adapter infrastructure only
- No LLM calls, no embedding, no feature extraction
- No REST endpoints — it is a WebSocket-only service
- No message production — it only consumes from RabbitMQ; it never publishes back
- No campaign detection, trust score calculation, or graph analysis

---

## 2. NestJS Module Structure

No god services. Each class has a single responsibility and stays well under 200 lines.

```
apps/websocket-gateway/
├── src/
│   ├── main.ts                                   # Bootstrap: NestJS app + Socket.IO server
│   ├── app.module.ts                             # Root module — imports all below
│   │
│   ├── rabbitmq-consumer/
│   │   ├── rabbitmq-consumer.module.ts           # Declares consumer, imports gateway module
│   │   ├── alert-consumer.ts                     # @MessagePattern handler for q.alert.push
│   │   └── alert-message.parser.ts               # Parses raw AMQP payload → typed AlertMessage
│   │
│   ├── gateway/
│   │   ├── gateway.module.ts                     # Declares ScorePushbackGateway
│   │   ├── score-pushback.gateway.ts             # @WebSocketGateway: rooms, fan-out, connection lifecycle
│   │   └── fan-out.emitter.ts                    # Thin wrapper: emits typed events to a room
│   │
│   ├── auth/
│   │   ├── auth.module.ts                        # Declares guard, imports ApiKeyResolverModule
│   │   ├── auth-handshake.guard.ts               # Socket.IO handshake API key validation
│   │   └── api-key.resolver.ts                   # Lookup + hash comparison against collector table
│   │
│   ├── redis-adapter/
│   │   ├── redis-adapter.module.ts               # Configures @socket.io/redis-adapter on startup
│   │   └── redis-adapter.factory.ts              # Creates Redis client pair (pub/sub) for adapter
│   │
│   ├── dto/
│   │   ├── score-pushback.dto.ts
│   │   ├── campaign-alert.dto.ts
│   │   ├── config-push.dto.ts
│   │   └── model-update.dto.ts
│   │
│   └── config/
│       └── gateway.config.ts                     # Zod-validated env schema, fails fast at startup
│
├── test/
│   ├── unit/
│   │   ├── auth-handshake.guard.spec.ts
│   │   └── alert-message.parser.spec.ts
│   └── integration/
│       └── gateway.integration.spec.ts
│
├── package.json
└── tsconfig.json
```

### Module dependency graph

```
AppModule
  └── RabbitMQConsumerModule
        └── GatewayModule
              └── AuthModule
  └── RedisAdapterModule
  └── ConfigModule (global)
```

`RedisAdapterModule` is initialised in `AppModule` before `RabbitMQConsumerModule` to ensure the Socket.IO server has the adapter attached before any messages are consumed.

---

## 3. Authentication Flow

### 3.1 API key transmission at handshake

The browser extension passes its API key in the Socket.IO handshake `auth` object. This is the Socket.IO-idiomatic mechanism; it is transmitted in the HTTP upgrade request before the WebSocket connection is established.

```typescript
// Extension client (browser)
const socket = io('wss://ws.dissipate.io', {
  auth: { token: '<api_key>' },
});
```

As a fallback for environments where the `auth` object is unavailable, the gateway also accepts the key in the `x-api-key` HTTP header during the upgrade request:

```typescript
const apiKey = client.handshake.auth?.token ?? client.handshake.headers['x-api-key'];
```

### 3.2 Key validation — `AuthHandshakeGuard`

Validation runs synchronously inside `handleConnection` before the socket enters any event loop. Steps:

1. Extract the raw API key from `handshake.auth.token` or `handshake.headers['x-api-key']`
2. If absent: call `client.disconnect(true)` immediately and return
3. Compute `SHA-256(rawKey)`
4. Query the `collectors` table: `SELECT collector_id, tier, is_active FROM collectors WHERE api_key_hash = $1`
5. If no row found, or `is_active = false`: call `client.disconnect(true)` and return
6. Check Redis revocation cache (`STRING revoked:{collector_id}`) — if present: disconnect
7. On success: attach `collector_id` and `tier` to `client.data`

The `api-key.resolver.ts` encapsulates steps 3–6. It uses a short-lived in-process cache (1-minute TTL, LRU, max 10 000 entries) to avoid a database round-trip on every new connection; revocations propagate within Redis TTL (≤ 5 minutes per design spec §15.9).

### 3.3 Invalid key behaviour

```
client.disconnect(true)  // terminates the WebSocket upgrade — no event is emitted to the client
```

The gateway logs `{ event: 'auth_failure', reason, ip, timestamp }` at WARN level. No information about why validation failed is sent to the client.

### 3.4 Room assignment

After successful validation, the socket is joined to a room named `device:{collector_id}`:

```typescript
client.data.collectorId = meta.collectorId;
client.data.tier = meta.tier;
await client.join(`device:${meta.collectorId}`);
```

This is the authoritative room name used by all fan-out operations. A single collector may have multiple concurrent extension instances (multiple browser tabs, multiple devices); all join the same room and all receive the same messages.

---

## 4. Message Flow

The complete path from worker to extension:

```
1.  Any analysis worker (Graph · ML · Campaign · Score) finishes processing and
    determines that a score or campaign state has changed.

2.  Worker publishes an AMQP message to the `alerts.trigger` topic exchange.
    Routing key: alert.score.{severity}  |  alert.campaign.{severity}
    Payload: AlertEnvelope (see §5 for schema)
    The message includes the target collector_id.

3.  RabbitMQ routes the message from `alerts.trigger` to `q.alert.push`
    (durable, bound with routing key pattern `alert.#`).

4.  The WebSocket gateway's `AlertConsumer` receives the message via
    @nestjs/microservices RabbitMQ transport (prefetch: 10, manual ack).

5.  `AlertMessageParser.parse()` deserialises and validates the raw AMQP
    payload. Invalid messages are NACK'd without requeue and counted
    for alerting. Valid messages produce a typed AlertMessage.

6.  The consumer calls `ScorePushbackGateway.fanOut(alertMessage)`.

7.  The gateway determines the target room: `device:{alertMessage.collector_id}`.

8.  `FanOutEmitter.emit(room, eventName, dto)` calls:
        this.server.to(room).emit(eventName, dto)
    This is a Socket.IO server-side emit — synchronous from the gateway's
    perspective, async delivery to clients.

9.  @socket.io/redis-adapter intercepts the emit. Because the adapter holds
    a Redis pub/sub channel shared across all gateway pods, it publishes the
    serialised payload to Redis. All other pods receive it and emit locally
    to any sockets in that room on their pod.

10. The browser extension's Socket.IO client receives the event on its
    persistent WebSocket connection.

11. The consumer sends a manual ACK to RabbitMQ. The message is removed
    from the queue.
```

If the target room has no connected sockets (the collector has no active extension instances), the emit is a no-op. The message is still ACK'd — delivery to an empty room is not an error.

---

## 5. Message Schemas

All DTOs are plain TypeScript interfaces used for type safety. Runtime validation at the consumer boundary uses `class-validator` decorators on class equivalents.

### 5.1 `AlertEnvelope` — inbound from RabbitMQ

```typescript
// The raw message consumed from q.alert.push
interface AlertEnvelope {
  alert_type: 'score_update' | 'campaign_alert' | 'config_push' | 'model_update';
  collector_id: string; // UUID — determines the target Socket.IO room
  severity: 'low' | 'medium' | 'high' | 'critical';
  payload: unknown; // Parsed according to alert_type
  published_at: string; // ISO-8601
  trace_id: string; // For distributed tracing correlation
}
```

### 5.2 `ScorePushbackDto` — emitted as event `score_update`

Sent when an analysis worker updates the bot or coordination score for an account or observation that a collector has submitted.

```typescript
interface ScorePushbackDto {
  event: 'score_update';
  entity_type: 'account' | 'observation';
  entity_id: string; // pseudonym_id or observation_id (UUID)
  scores: {
    automation: number; // 0.0 – 1.0: likelihood of automated/bot behaviour
    coordination: number; // 0.0 – 1.0: likelihood of coordinated behaviour
  };
  confidence: number; // 0.0 – 1.0: model confidence in the score
  model_version: string; // semver string of scoring model that produced result
  timestamp: string; // ISO-8601
}
```

### 5.3 `CampaignAlertDto` — emitted as event `campaign_alert`

Sent when a campaign is newly detected, confirmed, escalated, or resolved.

```typescript
interface CampaignAlertDto {
  event: 'campaign_alert';
  campaign_id: string; // UUID
  name: string; // Human-readable campaign label (e.g. "2026-05 Pro-X bot wave")
  status: 'detected' | 'confirmed' | 'escalated' | 'resolved';
  confidence: number; // 0.0 – 1.0
  account_count: number; // Number of accounts in campaign cluster
  observation_count: number; // Number of linked observations
  platforms: string[]; // e.g. ['x_twitter', 'telegram']
  narrative_category?: string; // Top-level narrative taxonomy label
  timestamp: string; // ISO-8601
}
```

### 5.4 `ConfigPushDto` — emitted as event `config_push`

Sent when the server has updated CSS selectors for a platform adapter after selector breakage detection (see operational-flows §Platform Adapter).

```typescript
interface ConfigPushDto {
  event: 'config_push';
  config_type: 'selectors';
  platform: string; // e.g. 'x_twitter', 'facebook', 'telegram'
  version: number; // Monotonically increasing config version
  selectors: {
    feed_container: string;
    post_item: string;
    author_handle: string;
    post_text: string;
    post_timestamp: string;
    engagement_counts?: string;
    [key: string]: string | undefined;
  };
  effective_from: string; // ISO-8601: extension should apply after this time
  changelog: string; // Brief human-readable description of what changed
}
```

### 5.5 `ModelUpdateDto` — emitted as event `model_update`

Sent when new ML model weights are available for the extension's on-device inference pipeline.

```typescript
interface ModelUpdateDto {
  event: 'model_update';
  model_type: 'bot_scorer' | 'embedding' | 'narrative_classifier';
  version: string; // semver
  download_url: string; // HTTPS URL to signed model asset (CDN or S3 presigned)
  checksum_sha256: string; // Hex-encoded SHA-256 of the model file
  size_bytes: number;
  changelog: string; // What changed in this model version
  mandatory: boolean; // If true, extension must update before continuing analysis
  expires_at?: string; // ISO-8601: if set, old version stops being accepted after this
}
```

---

## 6. Redis Adapter Configuration

### 6.1 Why Redis is used here and nowhere else in this component

Redis serves one purpose in the WebSocket gateway: enabling `@socket.io/redis-adapter` to synchronise room membership and fan-out across multiple gateway pods. When pod A emits to `device:{collector_id}`, the adapter publishes to a Redis pub/sub channel. Pod B and Pod C, which may hold sockets for the same room, pick up the pub/sub message and emit locally. Redis carries no business messages — no scores, no alerts, no application state.

This is consistent with design spec §6.8, which lists "Socket.IO room adapter" with `N/A (adapter use only — not a message bus)`.

### 6.2 Configuration

```typescript
// redis-adapter.factory.ts
import { createClient } from 'redis';
import { createAdapter } from '@socket.io/redis-adapter';

export async function buildRedisAdapter(redisUrl: string) {
  const pubClient = createClient({ url: redisUrl });
  const subClient = pubClient.duplicate();
  await Promise.all([pubClient.connect(), subClient.connect()]);
  return createAdapter(pubClient, subClient);
}
```

```typescript
// redis-adapter.module.ts
@Module({})
export class RedisAdapterModule implements NestModule {
  async configure(): Promise<void> {
    // Adapter is attached to the IO server in the module's onModuleInit
    // via IoAdapter override — see main.ts bootstrap
  }
}
```

In `main.ts`, the adapter is installed before `app.listen()`:

```typescript
const io = app.get(Server); // Socket.IO server instance
const adapter = await buildRedisAdapter(config.REDIS_URL);
io.adapter(adapter);
```

### 6.3 Standalone vs. Redis Cluster

| Deployment                 | `REDIS_URL` format                              | Notes                                                                         |
| -------------------------- | ----------------------------------------------- | ----------------------------------------------------------------------------- |
| Standalone (dev / staging) | `redis://localhost:6379`                        | Single node, no auth required in dev                                          |
| Standalone with auth       | `redis://:password@host:6379`                   | Production single-node                                                        |
| Redis Cluster              | Use `ioredis` cluster client instead of `redis` | `@socket.io/redis-adapter` supports both; swap client construction in factory |

For Redis Cluster, replace `createClient` from the `redis` package with `new Cluster([...nodes])` from `ioredis` and use `@socket.io/redis-adapter`'s cluster-compatible overload.

### 6.4 Redis unavailability — graceful degradation

Redis is not on the request path for individual socket connections or for RabbitMQ message processing. If Redis becomes unavailable:

- **Single-pod deployments**: unaffected — `@socket.io/redis-adapter` falls back to in-memory adapter behaviour within the pod; all sockets on that pod still receive messages
- **Multi-pod deployments**: intra-pod fan-out continues to work; cross-pod fan-out fails silently (a socket on pod B does not receive a message emitted by pod A's gateway while Redis is down). No error is surfaced to the client; the message is simply not delivered to that socket
- **Recovery**: when Redis reconnects, the adapter resumes normal cross-pod fan-out automatically; no restart required
- **Alerting**: the Redis client emits `error` events; these are caught and logged at ERROR level with metrics increment so that the operations team can detect the outage. The RabbitMQ consumer continues processing and ACK'ing messages during Redis downtime — messages are not held

The gateway does not implement replay of missed cross-pod deliveries after Redis recovery. See §9.3 for client reconnect and catch-up handling.

---

## 7. RabbitMQ Consumer Configuration

### 7.1 Queue binding

| Property               | Value                    |
| ---------------------- | ------------------------ |
| Exchange               | `alerts.trigger` (topic) |
| Routing key binding    | `alert.#`                |
| Queue name             | `q.alert.push`           |
| Durability             | Durable                  |
| Dead-letter exchange   | `alerts.dlx`             |
| Dead-letter queue      | `q.alert.push.dlq`       |
| Max delivery attempts  | 3                        |
| Prefetch (per channel) | 10                       |
| Ack mode               | Manual                   |

### 7.2 Consumer configuration in NestJS

```typescript
// main.ts — microservice transport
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
    noAck: false, // manual ack
  },
});
```

### 7.3 Message handling and ACK strategy

```
Message received
  → parse and validate (AlertMessageParser)
  → if invalid payload: NACK without requeue, increment parse_error counter, log WARN
  → if valid: fan-out to Socket.IO room
      → ACK unconditionally after fan-out attempt
         (Socket.IO delivery to an empty room is not an error)
  → if fan-out throws (internal error): NACK with requeue=true, increment fan_out_error counter
      → on third delivery: NACK without requeue (RabbitMQ DLQs the message)
```

The consumer does not retry inside the handler. RabbitMQ's built-in `x-max-delivery-count` provides retry semantics.

### 7.4 Dead-letter queue monitoring

Messages in `q.alert.push.dlq` indicate either malformed alert payloads or persistent fan-out errors. The operations team is alerted when DLQ depth exceeds configurable thresholds:

- **Warning**: DLQ depth > 10 messages
- **Critical**: DLQ depth > 50 messages, or DLQ receives any message with `delivery_count = 3` (exhausted retries)

DLQ messages are retained for 72 hours for post-mortem analysis. Manual replay is the recovery path — no automatic DLQ re-queuing.

---

## 8. Scaling

### 8.1 Why multiple pods require Redis adapter

Socket.IO connection state is local to each pod. Without the Redis adapter, a message consumed by pod A can only be emitted to sockets that are physically connected to pod A. If the target collector's extension is connected to pod B, it receives nothing. The `@socket.io/redis-adapter` solves this by broadcasting the emit payload via Redis pub/sub to all pods so each can deliver locally to its connected sockets.

### 8.2 Horizontal scaling behaviour

- All gateway pods consume from the same `q.alert.push` queue
- RabbitMQ distributes messages round-robin across all competing consumers (one consumer per pod)
- A single message is processed by exactly one pod; the adapter broadcasts to the others
- No special coordination between pods is required beyond the Redis adapter

### 8.3 HPA trigger

The primary HPA metric is **connected Socket.IO client count** (exposed via `/metrics` Prometheus endpoint):

```yaml
# kubernetes/websocket-gateway-hpa.yaml
metrics:
  - type: Pods
    pods:
      metric:
        name: websocket_connected_clients
      target:
        type: AverageValue
        averageValue: '5000' # Scale up when avg >5000 clients/pod
minReplicas: 2
maxReplicas: 20
```

Secondary trigger: RabbitMQ consumer lag on `q.alert.push` (via KEDA RabbitMQ scaler). If queue depth grows, additional pods are added to increase consumer throughput in parallel with fan-out throughput.

### 8.4 Session affinity

Socket.IO uses long-lived WebSocket connections. Once a client is connected to a pod, it stays on that pod for the session lifetime. Session affinity (sticky sessions) at the load balancer level is **not required** because:

- The Redis adapter handles cross-pod fan-out, so messages reach the client regardless of which pod consumed the RabbitMQ message
- The initial Socket.IO handshake HTTP request can land on any pod; subsequent WebSocket frames stay on the same TCP connection
- Socket.IO's HTTP long-polling fallback does require session affinity, but the gateway disables long-polling: only WebSocket transport is permitted (`transports: ['websocket']` in server config)

If long-polling is ever re-enabled (e.g., for environments that block WebSocket), sticky sessions must be added to the ingress/load balancer configuration.

---

## 9. Error Handling

### 9.1 Client disconnect during fan-out

Socket.IO handles this transparently. If a socket disconnects between the time `server.to(room).emit(...)` is called and the time delivery completes, Socket.IO discards the message silently. The gateway does not detect or handle this case — it is expected and benign.

### 9.2 RabbitMQ consumer reconnect

`@nestjs/microservices` RabbitMQ transport implements automatic reconnect with exponential backoff. During a RabbitMQ outage:

- The consumer connection is retried indefinitely with backoff: 1s, 2s, 4s … up to 30s max interval
- No messages are lost — they accumulate in the durable `q.alert.push` queue and are delivered when the consumer reconnects
- The gateway continues accepting WebSocket connections and authenticating clients during RabbitMQ downtime; it simply does not receive new alerts to fan out

When the consumer reconnects, RabbitMQ delivers queued messages in order. Prefetch 10 ensures the gateway does not get flooded immediately upon reconnect.

### 9.3 Extension client reconnect and catch-up

When a browser extension reconnects (page reload, browser restart, network interruption):

1. The extension's Socket.IO client reconnects with exponential backoff (built into the Socket.IO client library)
2. The handshake authentication guard runs again on each reconnect; the API key must still be valid
3. The socket is joined to `device:{collector_id}` again
4. **Missed messages during disconnection**: The gateway does not replay missed events by default. Missed alerts are treated as eventually consistent — the extension's next observation submission will trigger fresh scoring, and the current scores are always available by polling the REST API (`GET /v1/scores/{entity_id}`). If the reconnect gap is short (<30s), it is unlikely to matter in practice

**Optional replay path** (if required by product decision): The gateway can emit the last `N` score updates from a Redis list (`LIST last_scores:{collector_id}`, sliding window of 50 entries, populated by the fan-out emitter alongside the Socket.IO emit). This is a product decision, not a technical constraint. The list is not required for correctness — it is an optimisation for reconnecting clients. This spec does not mandate its implementation; it flags it as an available option.

### 9.4 Malformed messages from RabbitMQ

If `AlertMessageParser.parse()` throws:

- The message is NACK'd without requeue
- The raw payload is logged at WARN level (with PII fields stripped)
- A `parse_error_total` Prometheus counter is incremented
- The DLQ is not used for parse failures — these are programming or data errors, not transient failures

### 9.5 Unhandled exceptions in the consumer

NestJS's global exception filter is applied. Any unhandled exception in the message handler:

- Is caught and logged at ERROR level with full stack trace and `trace_id`
- Causes a NACK with requeue=true (up to `x-max-delivery-count` = 3)
- After 3 deliveries, the message moves to DLQ and an alert is fired

---

## 10. Extension Client Contract

The browser extension's Socket.IO client must implement the following contract to interoperate with the gateway. This section is normative for extension developers.

### 10.1 Connection

```typescript
import { io, Socket } from 'socket.io-client';

const socket: Socket = io('wss://ws.dissipate.io', {
  transports: ['websocket'], // WebSocket only — no polling fallback
  auth: {
    token: apiKey, // Plaintext API key — transmitted over TLS
  },
  reconnection: true,
  reconnectionDelay: 1000,
  reconnectionDelayMax: 30000,
  reconnectionAttempts: Infinity,
});
```

If the API key is invalid, the server calls `socket.disconnect(true)` immediately. The client receives a `disconnect` event with reason `'io server disconnect'`. The extension must not retry infinitely on auth failure — it should detect this reason and surface an error to the user rather than hammering the server.

```typescript
socket.on('disconnect', (reason) => {
  if (reason === 'io server disconnect') {
    // Server explicitly disconnected — auth failure or forced eviction
    // Do NOT auto-reconnect; show user an auth error
    handleAuthFailure();
  }
  // All other reasons: Socket.IO's built-in reconnect handles it
});
```

### 10.2 Subscription (optional — for future channel filtering)

Per design spec §15.8, the extension may send a `subscribe` event after connection to declare which channels it is interested in. The current gateway implementation delivers all events for the collector's room regardless of subscription declarations. This event is accepted but not filtered on — it is reserved for future use.

```typescript
socket.emit('subscribe', {
  channels: [
    { type: 'account', id: pseudonymId },
    { type: 'campaign', id: campaignId },
    { type: 'alert', severity: 'high' },
  ],
});
```

### 10.3 Handling `score_update`

```typescript
socket.on('score_update', (data: ScorePushbackDto) => {
  // Update local SQLite: upsert scores for data.entity_id
  localDb.upsertScore({
    entityType: data.entity_type,
    entityId: data.entity_id,
    automation: data.scores.automation,
    coordination: data.scores.coordination,
    updatedAt: data.timestamp,
  });
  // Re-render the feed overlay badge for this entity
  feedOverlay.refresh(data.entity_id);
});
```

### 10.4 Handling `campaign_alert`

```typescript
socket.on('campaign_alert', (data: CampaignAlertDto) => {
  localDb.upsertCampaign({
    campaignId: data.campaign_id,
    name: data.name,
    status: data.status,
    confidence: data.confidence,
    accountCount: data.account_count,
    platforms: data.platforms,
    updatedAt: data.timestamp,
  });
  if (data.status === 'confirmed' || data.status === 'escalated') {
    ui.showCampaignAlert(data);
  }
});
```

### 10.5 Handling `config_push`

```typescript
socket.on('config_push', (data: ConfigPushDto) => {
  if (data.config_type === 'selectors') {
    // Apply updated CSS selectors for the named platform
    platformAdapter.updateSelectors(data.platform, data.selectors, data.version);
    // Restart MutationObserver with new selectors
    platformAdapter.restartObserver();
  }
});
```

### 10.6 Handling `model_update`

```typescript
socket.on('model_update', (data: ModelUpdateDto) => {
  modelManager.scheduleUpdate({
    modelType: data.model_type,
    version: data.version,
    downloadUrl: data.download_url,
    checksum: data.checksum_sha256,
    sizeBytes: data.size_bytes,
    mandatory: data.mandatory,
  });
  // If mandatory === true, suspend analysis until update is downloaded and verified
});
```

### 10.7 Reconnect behaviour

The extension must handle reconnect transparently:

1. Socket.IO client reconnects automatically (exponential backoff, `reconnectionAttempts: Infinity`)
2. On reconnect, the `auth` object is re-sent; the gateway re-authenticates and re-joins the room
3. The extension should request a fresh score snapshot via REST API on reconnect if the disconnection lasted more than 60 seconds, to catch up on missed updates
4. `config_push` and `model_update` events include version numbers; the extension should always apply them if the version is higher than the locally cached version, regardless of whether a previous version was received

---

## 11. Testing Approach

### 11.1 Unit tests

**`auth-handshake.guard.spec.ts`**

- Valid API key → socket joined to `device:{collector_id}`, `client.data` populated
- Missing API key → `client.disconnect(true)` called, no room join
- Invalid API key (hash mismatch) → `client.disconnect(true)` called
- Revoked key (Redis flag present) → `client.disconnect(true)` called
- Inactive collector (`is_active = false`) → `client.disconnect(true)` called
- Uses `jest.spyOn` on `client.disconnect` and `client.join`; mocks `ApiKeyResolver`

**`alert-message.parser.spec.ts`**

- Parses valid `score_update` envelope correctly
- Parses valid `campaign_alert` envelope correctly
- Throws on missing required fields
- Throws on invalid `alert_type` value
- Throws on non-UUID `collector_id`
- Throws on non-ISO-8601 `published_at`

### 11.2 Integration tests

**`gateway.integration.spec.ts`**

Uses real infrastructure via `testcontainers`:

```typescript
// Start: RabbitMQ + Redis containers
// Bootstrap NestJS gateway app in test mode
// Connect a real Socket.IO test client with a valid API key
// Publish a test message to q.alert.push via amqplib
// Assert: client receives the correct event within 2000ms
// Assert: client does NOT receive events for a different collector_id
```

Test cases:

- Score update fan-out: publish `score_update` for collector A → only collector A's socket receives it
- Campaign alert fan-out: publish `campaign_alert` → client receives `campaign_alert` event with correct payload
- Config push delivery: publish `config_push` → client receives with correct platform and version
- Model update delivery: publish `model_update` → client receives with mandatory flag preserved
- Auth rejection: connect with invalid API key → connection closed within 500ms
- Empty room: publish message for collector with no connected socket → message is ACK'd, no error
- Multi-pod simulation: two gateway instances share same Redis adapter; client connected to instance A receives message consumed by instance B

### 11.3 Load test

Target: **10 000 concurrent Socket.IO connections per pod** without message delivery latency exceeding 500ms p99.

Tool: [k6](https://k6.io/) with the `k6-websocket` extension, or Artillery.

```
Ramp: 0 → 10 000 connections over 2 minutes
Steady state: 10 000 connections for 5 minutes, 100 messages/second published to q.alert.push
Metrics:
  - p50 / p95 / p99 message delivery latency (publish time to client receive time)
  - Connection establishment rate
  - Auth guard latency (p99 < 50ms)
  - Memory per pod (target: < 2 GiB at 10 000 connections)
  - RabbitMQ consumer lag (should remain near zero)
```

Acceptance criteria:

- p99 delivery latency < 500ms at 10 000 connections
- Zero message loss (all published messages ACK'd and delivered to connected sockets)
- Pod memory < 2 GiB
- No connection errors during steady state

---

## 12. Dependencies

### 12.1 Upstream

| Dependency   | Details                                                                                                                                                                                                                            |
| ------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **RabbitMQ** | Exchange `alerts.trigger` (topic), queue `q.alert.push` (durable). The gateway is a pure consumer — it never publishes. Any worker in the analysis pipeline that produces score or campaign results publishes to `alerts.trigger`. |

### 12.2 Lateral (infrastructure)

| Dependency | Purpose                                                       | Failure mode                                                                    |
| ---------- | ------------------------------------------------------------- | ------------------------------------------------------------------------------- |
| **Redis**  | `@socket.io/redis-adapter` pub/sub for multi-pod room fan-out | Unavailability degrades to single-pod fan-out; no business data loss (see §6.4) |

### 12.3 Downstream

| Dependency            | Details                                                                                                                                                               |
| --------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Browser Extension** | Socket.IO client consuming `score_update`, `campaign_alert`, `config_push`, `model_update` events. The gateway pushes; the extension pulls via persistent connection. |

### 12.4 No PostgreSQL dependency

The WebSocket Gateway does not connect to PostgreSQL. The sole database interaction is the API key lookup at handshake, which is performed against the `collectors` table. This lookup may be satisfied from:

- The in-process LRU cache (1-minute TTL, populated on first handshake per key)
- A direct PostgreSQL query via a shared `@nestjs/typeorm` connection — but this is the only query this component ever runs

If the API key validation query is the only reason for a PostgreSQL connection, consider externalising key resolution to a sidecar or a short-lived REST call to the Auth service to make the gateway's PostgreSQL dependency explicit and avoidable. This is a deployment decision, not a blocking constraint for the initial implementation.

### 12.5 No dependency on other Dissipate services at runtime

The gateway has no runtime calls to the Ingestion API, Analysis workers, Graph workers, LLM workers, or the Dashboard API. It is deliberately isolated: RabbitMQ in, Socket.IO out.

---

## 13. Environment Configuration

Validated at startup via Zod; missing or malformed values crash the process before accepting traffic.

```typescript
// config/gateway.config.ts
import { z } from 'zod';

export const GatewayConfigSchema = z.object({
  NODE_ENV: z.enum(['development', 'staging', 'production']),
  PORT: z.coerce.number().default(3001),
  RABBITMQ_URL: z.string().url(),
  REDIS_URL: z.string().url(),
  DATABASE_URL: z.string().url(), // API key lookups only
  CORS_ORIGINS: z.string(), // Comma-separated list of allowed origins
  LOG_LEVEL: z.enum(['debug', 'info', 'warn', 'error']).default('info'),
  API_KEY_CACHE_TTL_MS: z.coerce.number().default(60_000),
  API_KEY_CACHE_MAX_SIZE: z.coerce.number().default(10_000),
  SOCKET_PING_TIMEOUT_MS: z.coerce.number().default(20_000),
  SOCKET_PING_INTERVAL_MS: z.coerce.number().default(25_000),
});

export type GatewayConfig = z.infer<typeof GatewayConfigSchema>;
```

---

## 14. Observability

### Prometheus metrics (exposed at `GET /metrics`)

| Metric                             | Type      | Description                                                 |
| ---------------------------------- | --------- | ----------------------------------------------------------- |
| `websocket_connected_clients`      | Gauge     | Current number of connected Socket.IO clients on this pod   |
| `websocket_connections_total`      | Counter   | Total connections accepted since pod start                  |
| `websocket_auth_failures_total`    | Counter   | Handshake auth rejections (invalid/missing key)             |
| `rabbitmq_messages_consumed_total` | Counter   | Messages consumed from `q.alert.push`                       |
| `rabbitmq_messages_acked_total`    | Counter   | Messages successfully ACK'd                                 |
| `rabbitmq_messages_nacked_total`   | Counter   | Messages NACK'd (parse error or fan-out error)              |
| `rabbitmq_parse_errors_total`      | Counter   | Messages rejected due to invalid payload                    |
| `fan_out_duration_seconds`         | Histogram | Time from message received to `server.to(room).emit()` call |

### Structured log fields

Every log entry includes: `{ timestamp, level, component, collector_id?, trace_id?, event, ... }`.

Auth failure log (WARN): `{ event: 'auth_failure', reason: 'key_not_found' | 'key_inactive' | 'key_revoked' | 'key_missing', ip, timestamp }`

Fan-out log (DEBUG): `{ event: 'fan_out', room, event_name, collector_id, trace_id, latency_ms }`
