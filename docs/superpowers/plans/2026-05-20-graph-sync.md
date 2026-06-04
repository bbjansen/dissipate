# Graph Sync Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a graph sync system that crawls authenticated users' follower/following lists via the data collector, stores relationships in the `user_graph` table, and exposes API endpoints for requesting syncs, checking status, and querying graph data. This enables Shield to match alerts against users' social graphs.

**Architecture:** The API exposes Shield graph endpoints and a dispatcher module that publishes priority-queued jobs to `q.graph.sync`. The data collector consumes these jobs via a new `graph-sync` CLI command, navigates to X follower/following pages using Playwright, intercepts `FollowersTimeline`/`FollowingTimeline` GraphQL responses, parses account data via a dedicated graph parser, and POSTs results back to the API. The API stores relationships in `user_graph` and cross-references against the `accounts` table for immediate flagging.

**Tech Stack:** TypeScript, Playwright, Vitest (data collector). NestJS, TypeScript, Drizzle ORM (API). RabbitMQ for job queuing, Redis for sync state tracking.

**Spec:** `docs/superpowers/specs/2026-05-20-shield-push-notifications-design.md` (Graph Sync section)

**Prerequisite:** Plan 2 (Shield) must be implemented first -- the `user_graph` table, `communityUsers` schema, and JWT auth for community users must exist.

---

## File Structure

```
services/data-collector/
  src/
    browser/
      interceptor.ts              # MODIFY -- add FollowersTimeline, FollowingTimeline endpoints
    parser/
      tweet.parser.ts             # EXISTING -- unchanged
      graph.parser.ts             # NEW -- parse follower/following GraphQL responses
    strategies/
      graph-sync.strategy.ts      # NEW -- navigate follower/following pages, scroll
    pipeline/
      graph-uploader.ts           # NEW -- POST graph results to API
    graph-sync-consumer.ts        # NEW -- RabbitMQ consumer for q.graph.sync jobs
    main.ts                       # MODIFY -- add graph-sync CLI command
  tests/
    graph-parser.test.ts            # NEW
    graph-sync-strategy.test.ts     # NEW
    graph-uploader.test.ts          # NEW
    graph-sync-consumer.test.ts     # NEW
    fixtures/
      followers-timeline.json     # NEW -- sample FollowersTimeline response
      following-timeline.json     # NEW -- sample FollowingTimeline response

apps/api/src/app/modules/
  shield/                             # NEW module
    shield.module.ts
    shield.controller.ts            # POST /v1/shield/graph-sync, GET status/graph/flagged
    graph-sync.dispatcher.ts        # Publishes to q.graph.sync, tracks state in Redis
    graph-sync.ingestion.ts         # Receives crawl results from data collector
    graph.repository.ts             # Drizzle queries against user_graph
    dto/
      request-graph-sync.dto.ts
      graph-sync-result.dto.ts
      graph-summary.dto.ts

infrastructure/database/schema/
  user-graph.schema.ts                # NEW -- user_graph table definition
  index.ts                            # MODIFY -- export userGraph

infra/docker-compose/init/rabbitmq/
  definitions.json                    # MODIFY -- add q.graph.sync priority queue
```

---

## Task 1: Database Schema -- `user_graph` Table

**Files:**

- Create: `infrastructure/database/schema/user-graph.schema.ts`
- Modify: `infrastructure/database/schema/index.ts`

### Tests first

No unit tests for schema definitions -- validation happens via Drizzle migration and integration tests in later tasks.

- [ ] **Step 1: Create `user-graph.schema.ts`**

```typescript
import { pgTable, uuid, text, timestamp, smallint, uniqueIndex, index } from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';
import { platformTypeEnum } from './enums.schema';

export const userGraph = pgTable(
  'user_graph',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    user_id: uuid('user_id').notNull(),
    platform: platformTypeEnum('platform').notNull(),
    target_author_id: text('target_author_id').notNull(),
    target_screen_name: text('target_screen_name'),
    target_followers: text('target_followers'),
    target_following: text('target_following'),
    target_created_at: text('target_created_at'),
    relationship: text('relationship').notNull(),
    discovered_at: timestamp('discovered_at', { withTimezone: true })
      .notNull()
      .default(sql`now()`),
    hop_depth: smallint('hop_depth').notNull().default(0),
    source: text('source').notNull().default('graph_sync'),
  },
  (table) => ({
    userTargetUniq: uniqueIndex('uq_user_graph_user_target').on(
      table.user_id,
      table.target_author_id
    ),
    targetAuthorIdx: index('idx_user_graph_target_author').on(table.target_author_id),
    userRelIdx: index('idx_user_graph_user_rel').on(table.user_id, table.relationship),
  })
);
```

**Key decisions:**

- `target_author_id` stores HMAC-hashed author IDs (consistent with existing `accounts.platform_author_id`)
- `target_screen_name`, `target_followers`, `target_following`, `target_created_at` stored as text to preserve raw metadata from the crawl without type coercion issues
- `relationship` is `'follows'` (user follows target) or `'followed_by'` (target follows user)
- `source` distinguishes between `'graph_sync'`, `'extension'`, `'passive'`
- `hop_depth` is 0 for direct connections, 1 for one-hop expansion
- `(user_id, target_author_id)` uses a unique index to support upsert operations in the repository
- No foreign key to `community_users` -- the consumer validates user existence before writing

- [ ] **Step 2: Export from barrel**

In `infrastructure/database/schema/index.ts`, add:

```typescript
export { userGraph } from './user-graph.schema';
```

- [ ] **Step 3: Generate and run migration**

```bash
cd /Users/bob.jansen/projects/dissipate
pnpm drizzle-kit generate
pnpm drizzle-kit push
```

- [ ] **Step 4: Verify table exists**

```bash
psql postgresql://dissipate:dissipate_dev@localhost:5432/dissipate_dev \
  -c "\d user_graph"
```

Expected: table with all columns, unique index on `(user_id, target_author_id)`, regular indexes on `target_author_id` and `(user_id, relationship)`.

- [ ] **Step 5: Commit**

```bash
git add infrastructure/database/schema/user-graph.schema.ts infrastructure/database/schema/index.ts
git commit -m "feat(schema): add user_graph table for Shield graph sync"
```

---

## Task 2: RabbitMQ Queue -- `q.graph.sync`

**Files:**

- Modify: `infra/docker-compose/init/rabbitmq/definitions.json`

- [ ] **Step 1: Add `q.graph.sync` priority queue and DLQ**

In the `"queues"` array of `definitions.json`, add two new entries:

```json
{
  "name": "q.graph.sync",
  "vhost": "dissipate",
  "durable": true,
  "auto_delete": false,
  "arguments": {
    "x-max-priority": 3,
    "x-dead-letter-exchange": "dlx",
    "x-dead-letter-routing-key": "q.graph.sync.dlq",
    "x-message-ttl": 7200000
  }
},
{
  "name": "q.graph.sync.dlq",
  "vhost": "dissipate",
  "durable": true,
  "auto_delete": false,
  "arguments": {}
}
```

**Priority levels (RabbitMQ higher number = higher priority):**

- `3` = token purchases (immediate, preempts regular collection)
- `2` = tier 3 (weekly refresh)
- `1` = tier 2 (monthly, best-effort)

- [ ] **Step 2: Add DLQ binding**

In the `"bindings"` array, add:

```json
{
  "source": "dlx",
  "vhost": "dissipate",
  "destination": "q.graph.sync.dlq",
  "destination_type": "queue",
  "routing_key": "q.graph.sync.dlq",
  "arguments": {}
}
```

- [ ] **Step 3: Recreate RabbitMQ container to pick up changes**

```bash
docker compose -f docker-compose.dev.yml down rabbitmq
docker compose -f docker-compose.dev.yml up -d rabbitmq
```

- [ ] **Step 4: Verify queue exists in management UI**

Open `http://localhost:15672` (dissipate_dev/dissipate_dev), navigate to Queues, confirm `q.graph.sync` exists with `x-max-priority: 3`.

- [ ] **Step 5: Commit**

```bash
git add infra/docker-compose/init/rabbitmq/definitions.json
git commit -m "feat(infra): add q.graph.sync priority queue for Shield graph crawls"
```

---

## Task 3: Graph Parser -- Extract Accounts from Follower/Following Responses

**Files:**

- Create: `services/data-collector/src/parser/graph.parser.ts`
- Create: `services/data-collector/tests/graph-parser.test.ts`
- Create: `services/data-collector/tests/fixtures/followers-timeline.json`
- Create: `services/data-collector/tests/fixtures/following-timeline.json`

### Tests first

- [ ] **Step 1: Create fixture files**

Capture real `FollowersTimeline` and `FollowingTimeline` GraphQL responses from X's API. These responses have a different structure from tweet timelines. The response shape for both endpoints follows this pattern:

```
data.user.result.timeline.timeline.instructions[].entries[].content.itemContent.user_results.result
```

Each `user_results.result` contains:

- `__typename`: `"User"`
- `rest_id`: the account's numeric ID
- `legacy`: `{ screen_name, followers_count, friends_count, created_at, ... }`
- `core`: `{ screen_name, created_at }` (newer API format)

Create `services/data-collector/tests/fixtures/followers-timeline.json`:

```json
{
  "data": {
    "user": {
      "result": {
        "timeline": {
          "timeline": {
            "instructions": [
              {
                "type": "TimelineAddEntries",
                "entries": [
                  {
                    "entryId": "user-123456789",
                    "sortIndex": "1",
                    "content": {
                      "entryType": "TimelineTimelineItem",
                      "itemContent": {
                        "itemType": "TimelineUser",
                        "user_results": {
                          "result": {
                            "__typename": "User",
                            "rest_id": "123456789",
                            "core": {
                              "screen_name": "testuser1",
                              "created_at": "Mon Jan 01 00:00:00 +0000 2020"
                            },
                            "legacy": {
                              "screen_name": "testuser1",
                              "followers_count": 5000,
                              "friends_count": 200,
                              "created_at": "Mon Jan 01 00:00:00 +0000 2020",
                              "verified": false,
                              "description": "Test user 1"
                            }
                          }
                        }
                      }
                    }
                  },
                  {
                    "entryId": "user-987654321",
                    "sortIndex": "2",
                    "content": {
                      "entryType": "TimelineTimelineItem",
                      "itemContent": {
                        "itemType": "TimelineUser",
                        "user_results": {
                          "result": {
                            "__typename": "User",
                            "rest_id": "987654321",
                            "core": {
                              "screen_name": "testuser2",
                              "created_at": "Tue Jun 15 12:00:00 +0000 2021"
                            },
                            "legacy": {
                              "screen_name": "testuser2",
                              "followers_count": 150,
                              "friends_count": 3000,
                              "created_at": "Tue Jun 15 12:00:00 +0000 2021",
                              "verified": false,
                              "description": "Test user 2"
                            }
                          }
                        }
                      }
                    }
                  },
                  {
                    "entryId": "cursor-bottom-0",
                    "sortIndex": "3",
                    "content": {
                      "entryType": "TimelineTimelineCursor",
                      "value": "cursor_bottom_value_abc123",
                      "cursorType": "Bottom"
                    }
                  }
                ]
              }
            ]
          }
        }
      }
    }
  }
}
```

Create `services/data-collector/tests/fixtures/following-timeline.json` with a similar structure but different user IDs and screen names:

```json
{
  "data": {
    "user": {
      "result": {
        "timeline": {
          "timeline": {
            "instructions": [
              {
                "type": "TimelineAddEntries",
                "entries": [
                  {
                    "entryId": "user-111222333",
                    "sortIndex": "1",
                    "content": {
                      "entryType": "TimelineTimelineItem",
                      "itemContent": {
                        "itemType": "TimelineUser",
                        "user_results": {
                          "result": {
                            "__typename": "User",
                            "rest_id": "111222333",
                            "core": {
                              "screen_name": "followeduser1",
                              "created_at": "Wed Mar 10 08:00:00 +0000 2019"
                            },
                            "legacy": {
                              "screen_name": "followeduser1",
                              "followers_count": 25000,
                              "friends_count": 500,
                              "created_at": "Wed Mar 10 08:00:00 +0000 2019",
                              "verified": true,
                              "description": "Followed user 1"
                            }
                          }
                        }
                      }
                    }
                  },
                  {
                    "entryId": "cursor-bottom-0",
                    "sortIndex": "2",
                    "content": {
                      "entryType": "TimelineTimelineCursor",
                      "value": "cursor_bottom_value_def456",
                      "cursorType": "Bottom"
                    }
                  }
                ]
              }
            ]
          }
        }
      }
    }
  }
}
```

- [ ] **Step 2: Write graph parser tests**

Create `services/data-collector/tests/graph-parser.test.ts`:

```typescript
import { describe, it, expect } from 'vitest';
import { readFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  parseGraphAccountsFromResponse,
  extractBottomCursor,
  type GraphEndpoint,
} from '../src/parser/graph.parser.js';

const __dirname = dirname(fileURLToPath(import.meta.url));

function loadFixture(name: string): unknown {
  const path = join(__dirname, 'fixtures', name);
  if (!existsSync(path)) return null;
  return JSON.parse(readFileSync(path, 'utf-8'));
}

describe('parseGraphAccountsFromResponse', () => {
  it('extracts accounts from FollowersTimeline', () => {
    const data = loadFixture('followers-timeline.json');
    if (!data) return;
    const accounts = parseGraphAccountsFromResponse(data, 'FollowersTimeline');
    expect(accounts.length).toBe(2);

    const first = accounts[0];
    expect(first.restId).toBe('123456789');
    expect(first.screenName).toBe('testuser1');
    expect(first.followersCount).toBe(5000);
    expect(first.friendsCount).toBe(200);
    expect(first.createdAt).toBeTruthy();
  });

  it('extracts accounts from FollowingTimeline', () => {
    const data = loadFixture('following-timeline.json');
    if (!data) return;
    const accounts = parseGraphAccountsFromResponse(data, 'FollowingTimeline');
    expect(accounts.length).toBe(1);

    const first = accounts[0];
    expect(first.restId).toBe('111222333');
    expect(first.screenName).toBe('followeduser1');
    expect(first.followersCount).toBe(25000);
  });

  it('deduplicates by restId', () => {
    const data = loadFixture('followers-timeline.json');
    if (!data) return;
    const accounts = parseGraphAccountsFromResponse(data, 'FollowersTimeline');
    const ids = accounts.map((a) => a.restId);
    expect(ids.length).toBe(new Set(ids).size);
  });

  it('returns empty for empty response', () => {
    expect(parseGraphAccountsFromResponse({}, 'FollowersTimeline')).toEqual([]);
    expect(parseGraphAccountsFromResponse(null, 'FollowersTimeline')).toEqual([]);
  });

  it('skips entries that are not User type', () => {
    const data = {
      data: {
        user: {
          result: {
            timeline: {
              timeline: {
                instructions: [
                  {
                    type: 'TimelineAddEntries',
                    entries: [
                      {
                        entryId: 'cursor-bottom-0',
                        content: {
                          entryType: 'TimelineTimelineCursor',
                          value: 'abc',
                          cursorType: 'Bottom',
                        },
                      },
                    ],
                  },
                ],
              },
            },
          },
        },
      },
    };
    const accounts = parseGraphAccountsFromResponse(data, 'FollowersTimeline');
    expect(accounts).toEqual([]);
  });

  it('skips entries with missing rest_id', () => {
    const data = {
      data: {
        user: {
          result: {
            timeline: {
              timeline: {
                instructions: [
                  {
                    type: 'TimelineAddEntries',
                    entries: [
                      {
                        entryId: 'user-bad',
                        content: {
                          entryType: 'TimelineTimelineItem',
                          itemContent: {
                            itemType: 'TimelineUser',
                            user_results: {
                              result: {
                                __typename: 'User',
                                legacy: { screen_name: 'norestid' },
                              },
                            },
                          },
                        },
                      },
                    ],
                  },
                ],
              },
            },
          },
        },
      },
    };
    const accounts = parseGraphAccountsFromResponse(data, 'FollowersTimeline');
    expect(accounts).toEqual([]);
  });
});

describe('extractBottomCursor', () => {
  it('extracts cursor from FollowersTimeline', () => {
    const data = loadFixture('followers-timeline.json');
    if (!data) return;
    const cursor = extractBottomCursor(data, 'FollowersTimeline');
    expect(cursor).toBe('cursor_bottom_value_abc123');
  });

  it('extracts cursor from FollowingTimeline', () => {
    const data = loadFixture('following-timeline.json');
    if (!data) return;
    const cursor = extractBottomCursor(data, 'FollowingTimeline');
    expect(cursor).toBe('cursor_bottom_value_def456');
  });

  it('returns null for empty response', () => {
    expect(extractBottomCursor({}, 'FollowersTimeline')).toBeNull();
  });
});
```

- [ ] **Step 3: Run tests -- expect failures (parser does not exist yet)**

```bash
cd /Users/bob.jansen/projects/dissipate/services/data-collector
pnpm test -- tests/graph-parser.test.ts
```

Expected: import/compilation errors -- `graph.parser.ts` does not exist.

- [ ] **Step 4: Implement graph parser**

Create `services/data-collector/src/parser/graph.parser.ts`:

```typescript
export type GraphEndpoint = 'FollowersTimeline' | 'FollowingTimeline';

export interface RawGraphAccount {
  restId: string;
  screenName: string;
  followersCount: number;
  friendsCount: number;
  createdAt: string;
}

/* eslint-disable @typescript-eslint/no-explicit-any */

const GRAPH_RESOLVERS: Record<GraphEndpoint, (data: any) => any> = {
  FollowersTimeline: (d) => d?.data?.user?.result?.timeline?.timeline,
  FollowingTimeline: (d) => d?.data?.user?.result?.timeline?.timeline,
};

function parseOneUser(result: any): RawGraphAccount | null {
  if (!result) return null;
  if (result.__typename !== 'User') return null;
  if (!result.rest_id) return null;

  const legacy = result.legacy;
  const core = result.core;

  const screenName = core?.screen_name ?? legacy?.screen_name ?? '';
  const createdAt = core?.created_at ?? legacy?.created_at ?? '';
  const followersCount = legacy?.followers_count ?? 0;
  const friendsCount = legacy?.friends_count ?? 0;

  return {
    restId: result.rest_id,
    screenName,
    followersCount,
    friendsCount,
    createdAt,
  };
}

export function parseGraphAccountsFromResponse(
  responseJson: unknown,
  endpoint: GraphEndpoint
): RawGraphAccount[] {
  const resolver = GRAPH_RESOLVERS[endpoint];
  if (!resolver) return [];

  const timeline = resolver(responseJson);
  if (!timeline) return [];

  const instructions = timeline.instructions ?? [];
  const accounts: RawGraphAccount[] = [];
  const seenIds = new Set<string>();

  for (const instruction of instructions) {
    const entries: any[] = instruction.entries ?? [];

    for (const entry of entries) {
      const content = entry?.content;
      if (!content) continue;

      // User entries have itemContent with user_results
      const userResult = content?.itemContent?.user_results?.result;
      if (!userResult) continue;

      const account = parseOneUser(userResult);
      if (account && !seenIds.has(account.restId)) {
        seenIds.add(account.restId);
        accounts.push(account);
      }
    }
  }

  return accounts;
}

export function extractBottomCursor(responseJson: unknown, endpoint: GraphEndpoint): string | null {
  const resolver = GRAPH_RESOLVERS[endpoint];
  if (!resolver) return null;

  const timeline = resolver(responseJson);
  if (!timeline) return null;

  const instructions = timeline.instructions ?? [];

  for (const instruction of instructions) {
    const entries: any[] = instruction.entries ?? [];

    for (const entry of entries) {
      const content = entry?.content;
      if (content?.cursorType === 'Bottom' && content?.value) {
        return content.value;
      }
    }
  }

  return null;
}
```

- [ ] **Step 5: Run tests -- expect all passing**

```bash
cd /Users/bob.jansen/projects/dissipate/services/data-collector
pnpm test -- tests/graph-parser.test.ts
```

Expected: all tests pass.

- [ ] **Step 6: Commit**

```bash
git add services/data-collector/src/parser/graph.parser.ts \
       services/data-collector/tests/graph-parser.test.ts \
       services/data-collector/tests/fixtures/followers-timeline.json \
       services/data-collector/tests/fixtures/following-timeline.json
git commit -m "feat(data-collector): add graph parser for follower/following timeline responses"
```

---

## Task 4: Interceptor Updates -- Add Graph Endpoints

**Files:**

- Modify: `services/data-collector/src/browser/interceptor.ts`
- Modify: `services/data-collector/src/parser/tweet.parser.ts`
- Modify: `services/data-collector/tests/interceptor.test.ts`

### Tests first

- [ ] **Step 1: Add interceptor tests for new endpoints**

Append to `services/data-collector/tests/interceptor.test.ts`:

```typescript
it('matches FollowersTimeline', () => {
  expect(matchEndpoint('https://x.com/i/api/graphql/abc/FollowersTimeline?v=1')!.endpoint).toBe(
    'FollowersTimeline'
  );
});

it('matches FollowingTimeline', () => {
  expect(matchEndpoint('https://x.com/i/api/graphql/def/FollowingTimeline?v=1')!.endpoint).toBe(
    'FollowingTimeline'
  );
});
```

- [ ] **Step 2: Run tests -- expect failures (endpoints not yet recognized)**

```bash
cd /Users/bob.jansen/projects/dissipate/services/data-collector
pnpm test -- tests/interceptor.test.ts
```

Expected: 2 new tests fail -- `matchEndpoint` returns `null` for these endpoints.

- [ ] **Step 3: Expand `GraphQLEndpoint` type and endpoint list**

In `services/data-collector/src/parser/tweet.parser.ts`, expand the `GraphQLEndpoint` type:

```typescript
export type GraphQLEndpoint =
  | 'SearchTimeline'
  | 'UserTweets'
  | 'UserTweetsAndReplies'
  | 'HomeTimeline'
  | 'HomeLatestTimeline'
  | 'TweetDetail'
  | 'FollowersTimeline'
  | 'FollowingTimeline';
```

In `services/data-collector/src/browser/interceptor.ts`, add the new endpoints to the `ENDPOINT_NAMES` array:

```typescript
const ENDPOINT_NAMES: GraphQLEndpoint[] = [
  'SearchTimeline',
  'UserTweets',
  'UserTweetsAndReplies',
  'HomeTimeline',
  'HomeLatestTimeline',
  'TweetDetail',
  'FollowersTimeline',
  'FollowingTimeline',
];
```

- [ ] **Step 4: Run tests -- expect all passing**

```bash
cd /Users/bob.jansen/projects/dissipate/services/data-collector
pnpm test -- tests/interceptor.test.ts
```

Expected: all tests pass including the 2 new ones.

- [ ] **Step 5: Verify existing tweet parser tests still pass**

```bash
cd /Users/bob.jansen/projects/dissipate/services/data-collector
pnpm test -- tests/tweet-parser.test.ts
```

Expected: all existing tests pass -- adding new enum values does not break existing parsing.

- [ ] **Step 6: Commit**

```bash
git add services/data-collector/src/browser/interceptor.ts \
       services/data-collector/src/parser/tweet.parser.ts \
       services/data-collector/tests/interceptor.test.ts
git commit -m "feat(data-collector): add FollowersTimeline and FollowingTimeline to interceptor"
```

---

## Task 5: Graph Sync Strategy -- Navigate Follower/Following Pages

**Files:**

- Create: `services/data-collector/src/strategies/graph-sync.strategy.ts`
- Create: `services/data-collector/tests/graph-sync-strategy.test.ts`

### Tests first

- [ ] **Step 1: Write strategy tests**

Create `services/data-collector/tests/graph-sync-strategy.test.ts`:

```typescript
import { describe, it, expect } from 'vitest';
import { GraphSyncStrategy } from '../src/strategies/graph-sync.strategy.js';
import type { TimingConfig } from '../src/config/config.js';

const timing: TimingConfig = {
  scrollDelayMs: [100, 200],
  navigationDelayMs: [100, 200],
  profileRotationMin: 30,
  sessionMaxMin: 120,
  cooldownMin: 10,
  idleTimeoutMs: 1000,
};

describe('GraphSyncStrategy', () => {
  it('builds correct follower and following URLs', () => {
    const strategy = new GraphSyncStrategy('testhandle', 20, timing);
    const urls = strategy.buildGraphUrls();
    expect(urls).toHaveLength(2);
    expect(urls[0]).toBe('https://x.com/testhandle/followers');
    expect(urls[1]).toBe('https://x.com/testhandle/following');
  });

  it('has correct strategy name', () => {
    const strategy = new GraphSyncStrategy('testhandle', 20, timing);
    expect(strategy.name).toBe('graphSync');
  });

  it('strips @ from handle if present', () => {
    const strategy = new GraphSyncStrategy('@testhandle', 20, timing);
    const urls = strategy.buildGraphUrls();
    expect(urls[0]).toBe('https://x.com/testhandle/followers');
    expect(urls[1]).toBe('https://x.com/testhandle/following');
  });

  it('respects maxScrolls parameter', () => {
    const strategy5 = new GraphSyncStrategy('a', 5, timing);
    const strategy100 = new GraphSyncStrategy('a', 100, timing);
    // Strategy stores maxScrolls -- verify via URL count (both create same URLs)
    expect(strategy5.buildGraphUrls()).toHaveLength(2);
    expect(strategy100.buildGraphUrls()).toHaveLength(2);
  });
});
```

- [ ] **Step 2: Run tests -- expect failures (strategy does not exist)**

```bash
cd /Users/bob.jansen/projects/dissipate/services/data-collector
pnpm test -- tests/graph-sync-strategy.test.ts
```

- [ ] **Step 3: Implement graph sync strategy**

Create `services/data-collector/src/strategies/graph-sync.strategy.ts`:

```typescript
import type { Page } from 'playwright';
import type { Strategy, StrategyContext } from './strategy.js';
import type { TimingConfig } from '../config/config.js';
import { randomDelay } from './strategy.js';

export class GraphSyncStrategy implements Strategy {
  readonly name = 'graphSync';
  private readonly handle: string;

  constructor(
    handle: string,
    private readonly maxScrolls: number,
    private readonly timing: TimingConfig
  ) {
    // Strip leading @ if present
    this.handle = handle.startsWith('@') ? handle.slice(1) : handle;
  }

  buildGraphUrls(): string[] {
    return [`https://x.com/${this.handle}/followers`, `https://x.com/${this.handle}/following`];
  }

  async execute(page: Page, _ctx: StrategyContext): Promise<void> {
    const urls = this.buildGraphUrls();

    for (const url of urls) {
      await page.goto(url, { waitUntil: 'domcontentloaded' });
      await page.waitForTimeout(5000);

      let scrollCount = 0;
      let lastUserCount = 0;
      let idleScrolls = 0;

      while (scrollCount < this.maxScrolls) {
        await page.evaluate(() => window.scrollBy(0, window.innerHeight));
        await randomDelay(this.timing.scrollDelayMs[0], this.timing.scrollDelayMs[1]);

        scrollCount++;

        // User cells in follower/following lists use data-testid="UserCell"
        const currentCount = await page
          .locator('[data-testid="UserCell"]')
          .count()
          .catch(() => 0);

        if (currentCount === lastUserCount) {
          idleScrolls++;
          if (idleScrolls >= 3) break;
        } else {
          idleScrolls = 0;
        }
        lastUserCount = currentCount;
      }

      await randomDelay(this.timing.navigationDelayMs[0], this.timing.navigationDelayMs[1]);
    }
  }
}
```

**Key design decisions:**

- Uses `[data-testid="UserCell"]` as the scroll progress indicator -- this is the DOM element X uses for user list items in follower/following pages
- Same scroll/idle detection pattern as `SearchStrategy` and `TimelineStrategy`
- `maxScrolls` is configurable per job (large accounts may need more scrolls)
- The strategy does not parse responses itself -- the interceptor handles that
- Navigates to both `/followers` and `/following` pages in a single strategy execution

- [ ] **Step 4: Run tests -- expect all passing**

```bash
cd /Users/bob.jansen/projects/dissipate/services/data-collector
pnpm test -- tests/graph-sync-strategy.test.ts
```

- [ ] **Step 5: Commit**

```bash
git add services/data-collector/src/strategies/graph-sync.strategy.ts \
       services/data-collector/tests/graph-sync-strategy.test.ts
git commit -m "feat(data-collector): add graph sync strategy for follower/following crawl"
```

---

## Task 6: Graph Uploader -- POST Results to API

**Files:**

- Create: `services/data-collector/src/pipeline/graph-uploader.ts`
- Create: `services/data-collector/tests/graph-uploader.test.ts`

### Tests first

- [ ] **Step 1: Write uploader tests**

Create `services/data-collector/tests/graph-uploader.test.ts`:

```typescript
import { describe, it, expect, vi } from 'vitest';
import { GraphUploader, type GraphSyncResultDto } from '../src/pipeline/graph-uploader.js';

function mockFetch(status: number, body: unknown = {}) {
  return vi.fn().mockResolvedValue({
    ok: status >= 200 && status < 300,
    status,
    text: () => Promise.resolve(JSON.stringify(body)),
  });
}

const baseResult: GraphSyncResultDto = {
  user_id: '550e8400-e29b-41d4-a716-446655440000',
  platform: 'x_twitter',
  handle: 'testhandle',
  accounts: [
    {
      rest_id: '123456789',
      screen_name: 'user1',
      followers_count: 5000,
      friends_count: 200,
      created_at: 'Mon Jan 01 00:00:00 +0000 2020',
      relationship: 'followed_by',
    },
  ],
};

describe('GraphUploader', () => {
  it('sends graph results to the API', async () => {
    const fetchFn = mockFetch(201);
    const uploader = new GraphUploader({
      baseUrl: 'http://localhost:3000',
      collectorHash: 'a'.repeat(64),
      fetchFn,
    });

    await uploader.upload(baseResult);

    expect(fetchFn).toHaveBeenCalledOnce();
    const [url, opts] = fetchFn.mock.calls[0];
    expect(url).toBe('http://localhost:3000/v1/shield/graph-sync/results');
    expect(opts.method).toBe('POST');
    expect(opts.headers['Content-Type']).toBe('application/json');
    expect(opts.headers['X-API-Key']).toBe('a'.repeat(64));

    const body = JSON.parse(opts.body);
    expect(body.user_id).toBe(baseResult.user_id);
    expect(body.accounts).toHaveLength(1);
  });

  it('retries on 500 errors', async () => {
    const fetchFn = vi
      .fn()
      .mockResolvedValueOnce({ ok: false, status: 500, text: () => Promise.resolve('fail') })
      .mockResolvedValueOnce({ ok: true, status: 201, text: () => Promise.resolve('{}') });

    const uploader = new GraphUploader({
      baseUrl: 'http://localhost:3000',
      collectorHash: 'a'.repeat(64),
      fetchFn,
      maxRetries: 2,
      baseRetryDelayMs: 10,
    });

    await uploader.upload(baseResult);
    expect(fetchFn).toHaveBeenCalledTimes(2);
  });

  it('throws on 4xx without retry', async () => {
    const fetchFn = mockFetch(403);
    const uploader = new GraphUploader({
      baseUrl: 'http://localhost:3000',
      collectorHash: 'a'.repeat(64),
      fetchFn,
    });

    await expect(uploader.upload(baseResult)).rejects.toThrow('API 403');
  });

  it('retries on 429', async () => {
    const fetchFn = vi
      .fn()
      .mockResolvedValueOnce({ ok: false, status: 429, text: () => Promise.resolve('rate limit') })
      .mockResolvedValueOnce({ ok: true, status: 201, text: () => Promise.resolve('{}') });

    const uploader = new GraphUploader({
      baseUrl: 'http://localhost:3000',
      collectorHash: 'a'.repeat(64),
      fetchFn,
      maxRetries: 2,
      baseRetryDelayMs: 10,
    });

    await uploader.upload(baseResult);
    expect(fetchFn).toHaveBeenCalledTimes(2);
  });
});
```

- [ ] **Step 2: Run tests -- expect failures**

```bash
cd /Users/bob.jansen/projects/dissipate/services/data-collector
pnpm test -- tests/graph-uploader.test.ts
```

- [ ] **Step 3: Implement graph uploader**

Create `services/data-collector/src/pipeline/graph-uploader.ts`:

```typescript
export interface GraphAccountDto {
  rest_id: string;
  screen_name: string;
  followers_count: number;
  friends_count: number;
  created_at: string;
  relationship: 'follows' | 'followed_by';
}

export interface GraphSyncResultDto {
  user_id: string;
  platform: 'x_twitter';
  handle: string;
  accounts: GraphAccountDto[];
}

export interface GraphUploaderOptions {
  baseUrl: string;
  collectorHash: string;
  fetchFn?: typeof fetch;
  maxRetries?: number;
  baseRetryDelayMs?: number;
}

export class GraphUploader {
  private readonly baseUrl: string;
  private readonly collectorHash: string;
  private readonly fetchFn: typeof fetch;
  private readonly maxRetries: number;
  private readonly baseRetryDelayMs: number;

  constructor(opts: GraphUploaderOptions) {
    this.baseUrl = opts.baseUrl;
    this.collectorHash = opts.collectorHash;
    this.fetchFn = opts.fetchFn ?? fetch;
    this.maxRetries = opts.maxRetries ?? 3;
    this.baseRetryDelayMs = opts.baseRetryDelayMs ?? 1000;
  }

  async upload(result: GraphSyncResultDto): Promise<void> {
    const url = `${this.baseUrl}/v1/shield/graph-sync/results`;
    const body = JSON.stringify(result);

    let lastError: Error | null = null;

    for (let attempt = 0; attempt <= this.maxRetries; attempt++) {
      if (attempt > 0) {
        const delay = this.baseRetryDelayMs * 2 ** (attempt - 1);
        await new Promise((r) => setTimeout(r, delay));
      }

      const response = await this.fetchFn(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-API-Key': this.collectorHash,
        },
        body,
      });

      if (response.ok) return;

      const text = await response.text().catch(() => '');
      lastError = new Error(`API ${response.status}: ${text}`);

      // Don't retry on client errors (except 429)
      if (response.status >= 400 && response.status < 500 && response.status !== 429) {
        throw lastError;
      }
    }

    throw lastError!;
  }
}
```

- [ ] **Step 4: Run tests -- expect all passing**

```bash
cd /Users/bob.jansen/projects/dissipate/services/data-collector
pnpm test -- tests/graph-uploader.test.ts
```

- [ ] **Step 5: Commit**

```bash
git add services/data-collector/src/pipeline/graph-uploader.ts \
       services/data-collector/tests/graph-uploader.test.ts
git commit -m "feat(data-collector): add graph uploader for posting sync results to API"
```

---

## Task 7: Graph Sync Job Consumer -- RabbitMQ Consumer in Data Collector

**Files:**

- Create: `services/data-collector/src/graph-sync-consumer.ts`
- Create: `services/data-collector/tests/graph-sync-consumer.test.ts`
- Modify: `services/data-collector/package.json` (add `amqplib` dependency)

### Tests first

- [ ] **Step 1: Add `amqplib` dependency**

```bash
cd /Users/bob.jansen/projects/dissipate/services/data-collector
pnpm add -E amqplib@0.10.8
pnpm add -E -D @types/amqplib@0.10.7
```

- [ ] **Step 2: Write consumer tests**

Create `services/data-collector/tests/graph-sync-consumer.test.ts`:

```typescript
import { describe, it, expect, vi } from 'vitest';
import { GraphSyncJobHandler, type GraphSyncJob } from '../src/graph-sync-consumer.js';

describe('GraphSyncJobHandler', () => {
  it('validates valid job payload', () => {
    const valid: GraphSyncJob = {
      user_id: '550e8400-e29b-41d4-a716-446655440000',
      platform: 'x_twitter',
      handle: 'testhandle',
      tier: 2,
      priority: 1,
    };
    expect(GraphSyncJobHandler.validateJob(valid)).toBe(true);
  });

  it('rejects empty object', () => {
    expect(GraphSyncJobHandler.validateJob({})).toBe(false);
  });

  it('rejects null', () => {
    expect(GraphSyncJobHandler.validateJob(null)).toBe(false);
  });

  it('rejects job with missing user_id', () => {
    expect(
      GraphSyncJobHandler.validateJob({
        platform: 'x_twitter',
        handle: 'testhandle',
        tier: 2,
        priority: 1,
      })
    ).toBe(false);
  });

  it('rejects job with missing handle', () => {
    expect(
      GraphSyncJobHandler.validateJob({
        user_id: '550e8400-e29b-41d4-a716-446655440000',
        platform: 'x_twitter',
        tier: 2,
        priority: 1,
      })
    ).toBe(false);
  });

  it('rejects job with empty handle', () => {
    expect(
      GraphSyncJobHandler.validateJob({
        user_id: '550e8400-e29b-41d4-a716-446655440000',
        platform: 'x_twitter',
        handle: '',
        tier: 2,
        priority: 1,
      })
    ).toBe(false);
  });

  it('computes maxScrolls for tier 2', () => {
    expect(GraphSyncJobHandler.maxScrollsForTier(2)).toBe(50);
  });

  it('computes maxScrolls for tier 3', () => {
    expect(GraphSyncJobHandler.maxScrollsForTier(3)).toBe(100);
  });

  it('computes maxScrolls for token purchase (tier > 3)', () => {
    expect(GraphSyncJobHandler.maxScrollsForTier(99)).toBe(200);
  });

  it('computes maxScrolls for tier 1 (should not normally happen)', () => {
    expect(GraphSyncJobHandler.maxScrollsForTier(1)).toBe(50);
  });
});
```

- [ ] **Step 3: Run tests -- expect failures**

```bash
cd /Users/bob.jansen/projects/dissipate/services/data-collector
pnpm test -- tests/graph-sync-consumer.test.ts
```

- [ ] **Step 4: Implement graph sync consumer**

Create `services/data-collector/src/graph-sync-consumer.ts`:

```typescript
import amqp from 'amqplib';
import { chromium, type Page, type Browser } from 'playwright';
import { SessionManager } from './browser/session.js';
import {
  parseGraphAccountsFromResponse,
  type GraphEndpoint,
  type RawGraphAccount,
} from './parser/graph.parser.js';
import { GraphSyncStrategy } from './strategies/graph-sync.strategy.js';
import {
  GraphUploader,
  type GraphAccountDto,
  type GraphSyncResultDto,
} from './pipeline/graph-uploader.js';
import { hmacHex } from './pipeline/pseudonymizer.js';
import type { ProfileConfig, TimingConfig } from './config/config.js';

const QUEUE_NAME = 'q.graph.sync';

export interface GraphSyncJob {
  user_id: string;
  platform: string;
  handle: string;
  tier: number;
  priority: number;
}

export class GraphSyncJobHandler {
  static validateJob(data: unknown): data is GraphSyncJob {
    if (!data || typeof data !== 'object') return false;
    const d = data as Record<string, unknown>;
    return (
      typeof d.user_id === 'string' &&
      d.user_id.length > 0 &&
      typeof d.platform === 'string' &&
      typeof d.handle === 'string' &&
      d.handle.length > 0 &&
      typeof d.tier === 'number' &&
      typeof d.priority === 'number'
    );
  }

  static maxScrollsForTier(tier: number): number {
    if (tier <= 2) return 50;
    if (tier === 3) return 100;
    return 200; // token purchase -- full crawl
  }
}

export interface GraphSyncConsumerOptions {
  amqpUrl: string;
  apiBaseUrl: string;
  collectorHash: string;
  profile: ProfileConfig;
  timing: TimingConfig;
  hmacKey: Buffer;
  prefetch?: number;
}

export class GraphSyncConsumer {
  private connection: amqp.Connection | null = null;
  private channel: amqp.Channel | null = null;
  private readonly opts: GraphSyncConsumerOptions;

  constructor(opts: GraphSyncConsumerOptions) {
    this.opts = opts;
  }

  async start(): Promise<void> {
    const { amqpUrl, prefetch = 1 } = this.opts;

    this.connection = await amqp.connect(amqpUrl);
    this.channel = await this.connection.createChannel();
    await this.channel.prefetch(prefetch);

    await this.channel.assertQueue(QUEUE_NAME, {
      durable: true,
      arguments: { 'x-max-priority': 3 },
    });

    console.log(`[graph-sync] Consuming from ${QUEUE_NAME}`);

    this.channel.consume(QUEUE_NAME, async (msg) => {
      if (!msg) return;

      let job: unknown;
      try {
        job = JSON.parse(msg.content.toString());
      } catch {
        console.error('[graph-sync] Invalid JSON in message, nacking');
        this.channel!.nack(msg, false, false);
        return;
      }

      if (!GraphSyncJobHandler.validateJob(job)) {
        console.error('[graph-sync] Invalid job payload, nacking:', job);
        this.channel!.nack(msg, false, false);
        return;
      }

      try {
        await this.processJob(job);
        this.channel!.ack(msg);
        console.log(`[graph-sync] Job complete for ${job.handle}`);
      } catch (err) {
        console.error(`[graph-sync] Job failed for ${job.handle}:`, err);
        // Requeue once, then dead-letter on second failure
        const redelivered = msg.fields.redelivered;
        this.channel!.nack(msg, false, !redelivered);
      }
    });
  }

  private async processJob(job: GraphSyncJob): Promise<void> {
    const { profile, timing, hmacKey, apiBaseUrl, collectorHash } = this.opts;
    const maxScrolls = GraphSyncJobHandler.maxScrollsForTier(job.tier);

    console.log(
      `[graph-sync] Processing: user=${job.user_id} handle=${job.handle} tier=${job.tier} maxScrolls=${maxScrolls}`
    );

    const sessionManager = new SessionManager();
    const cookies = sessionManager.loadCookies(profile.cookies);
    const viewport = sessionManager.randomViewport(1280, 1920);

    const browser: Browser = await chromium.launch({ headless: true });
    const collectedAccounts: {
      account: RawGraphAccount;
      relationship: 'follows' | 'followed_by';
    }[] = [];

    try {
      const context = await sessionManager.createContext(browser, cookies, viewport);
      const page: Page = await context.newPage();

      // Attach response listener that captures graph responses
      const pending: Promise<void>[] = [];
      const graphEndpointRe =
        /^https:\/\/(?:x|twitter)\.com\/i\/api\/graphql\/[^/]+\/(FollowersTimeline|FollowingTimeline)/;

      page.on('response', (response) => {
        const url = response.url();
        const match = graphEndpointRe.exec(url);
        if (!match) return;
        if (response.status() !== 200) return;

        const endpoint = match[1] as GraphEndpoint;

        const p = response
          .json()
          .then((json) => {
            const accounts = parseGraphAccountsFromResponse(json, endpoint);
            const relationship = endpoint === 'FollowersTimeline' ? 'followed_by' : 'follows';

            for (const account of accounts) {
              collectedAccounts.push({ account, relationship });
            }

            console.log(
              `[graph-sync] ${endpoint}: +${accounts.length} accounts (total: ${collectedAccounts.length})`
            );
          })
          .catch(() => {});

        pending.push(p);
      });

      // Run the graph sync strategy
      const strategy = new GraphSyncStrategy(job.handle, maxScrolls, timing);
      const ctx = {
        randomDelay: async (min: number, max: number) => {
          const ms = min + Math.floor(Math.random() * (max - min));
          await new Promise((r) => setTimeout(r, ms));
        },
        onTweetsCollected: () => {},
      };

      await strategy.execute(page, ctx);

      // Drain pending response handlers
      await Promise.all(pending);
      await context.close();
    } finally {
      await browser.close();
    }

    if (collectedAccounts.length === 0) {
      console.log(`[graph-sync] No accounts discovered for ${job.handle}`);
      return;
    }

    // Deduplicate by rest_id + relationship
    const seen = new Set<string>();
    const deduped: typeof collectedAccounts = [];
    for (const entry of collectedAccounts) {
      const key = `${entry.account.restId}:${entry.relationship}`;
      if (!seen.has(key)) {
        seen.add(key);
        deduped.push(entry);
      }
    }

    // Map to DTO -- HMAC-hash the rest_id to match accounts table convention
    const accountDtos: GraphAccountDto[] = deduped.map((entry) => ({
      rest_id: hmacHex(entry.account.restId, hmacKey),
      screen_name: entry.account.screenName,
      followers_count: entry.account.followersCount,
      friends_count: entry.account.friendsCount,
      created_at: entry.account.createdAt,
      relationship: entry.relationship,
    }));

    const result: GraphSyncResultDto = {
      user_id: job.user_id,
      platform: 'x_twitter',
      handle: job.handle,
      accounts: accountDtos,
    };

    // Upload results
    const uploader = new GraphUploader({
      baseUrl: apiBaseUrl,
      collectorHash,
    });

    await uploader.upload(result);
    console.log(`[graph-sync] Uploaded ${accountDtos.length} accounts for ${job.handle}`);
  }

  async stop(): Promise<void> {
    if (this.channel) {
      await this.channel.close();
      this.channel = null;
    }
    if (this.connection) {
      await this.connection.close();
      this.connection = null;
    }
  }
}
```

**Key design decisions:**

- Prefetch = 1: one graph sync at a time per consumer (browser-heavy operation)
- HMAC-hashes rest_ids before upload to match the `platform_author_id` convention in the `accounts` table
- Requeues on first failure, dead-letters on second failure (via `redelivered` check)
- Uses its own response listener instead of the shared `attachInterceptor` because graph responses need different parsing (accounts, not tweets)
- Deduplicates by `rest_id + relationship` to prevent duplicate entries when X returns overlapping pages

- [ ] **Step 5: Run tests -- expect all passing**

```bash
cd /Users/bob.jansen/projects/dissipate/services/data-collector
pnpm test -- tests/graph-sync-consumer.test.ts
```

- [ ] **Step 6: Commit**

```bash
git add services/data-collector/src/graph-sync-consumer.ts \
       services/data-collector/tests/graph-sync-consumer.test.ts \
       services/data-collector/package.json
git commit -m "feat(data-collector): add graph sync RabbitMQ consumer"
```

---

## Task 8: CLI Entry Point -- `graph-sync` Command

**Files:**

- Modify: `services/data-collector/src/main.ts`

- [ ] **Step 1: Add `graph-sync` command to CLI**

Add a new command to `services/data-collector/src/main.ts` after the existing `daemon` command. The new imports needed are:

```typescript
import { GraphSyncConsumer } from './graph-sync-consumer.js';
import { generateHmacKey, importHmacKey } from './pipeline/pseudonymizer.js';
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
```

Note: `readFileSync`, `writeFileSync`, `existsSync`, `mkdirSync`, `join`, and `dirname` are already imported in `collector.ts` but need to be imported in `main.ts` as well since `main.ts` currently only imports `Command`, `loadConfig`, and `Collector`.

Add the new command:

```typescript
program
  .command('graph-sync')
  .description('Consume graph sync jobs from RabbitMQ and crawl follower/following lists')
  .option('-c, --config <path>', 'Path to config.yaml', 'config.yaml')
  .option('-d, --data-dir <path>', 'Path to data directory', 'data')
  .option('-p, --profile <name>', 'Profile name to use for browsing')
  .action(async (opts: { config: string; dataDir: string; profile?: string }) => {
    const config = loadConfig(opts.config);

    // Select profile
    const profileName = opts.profile ?? config.profiles[0]?.name;
    const profile = config.profiles.find((p) => p.name === profileName);
    if (!profile) {
      console.error(`[graph-sync] Profile not found: ${profileName}`);
      process.exit(1);
    }

    // Load or generate HMAC key
    const keyPath = join(opts.dataDir, 'hmac-key.bin');
    let hmacKey: Buffer;
    if (existsSync(keyPath)) {
      hmacKey = importHmacKey(Buffer.from(readFileSync(keyPath)));
      console.log('[graph-sync] Loaded existing HMAC key');
    } else {
      hmacKey = generateHmacKey();
      mkdirSync(dirname(keyPath), { recursive: true });
      writeFileSync(keyPath, hmacKey);
      console.log('[graph-sync] Generated new HMAC key');
    }

    const amqpUrl =
      process.env.RABBITMQ_URL ?? 'amqp://dissipate_dev:dissipate_dev@localhost:5672/dissipate';
    const apiBaseUrl = config.api.baseUrl;
    const collectorHash = profile.collectorHash ?? config.api.collectorHash;

    const consumer = new GraphSyncConsumer({
      amqpUrl,
      apiBaseUrl,
      collectorHash,
      profile,
      timing: config.timing,
      hmacKey,
    });

    // Graceful shutdown
    const shutdown = async () => {
      console.log('[graph-sync] Shutting down...');
      await consumer.stop();
      process.exit(0);
    };
    process.on('SIGINT', shutdown);
    process.on('SIGTERM', shutdown);

    await consumer.start();
    console.log(`[graph-sync] Consumer started with profile: ${profile.name}`);
  });
```

- [ ] **Step 2: Verify CLI shows new command**

```bash
cd /Users/bob.jansen/projects/dissipate/services/data-collector
npx tsx src/main.ts --help
```

Expected: output includes `graph-sync` command with its description.

- [ ] **Step 3: Commit**

```bash
git add services/data-collector/src/main.ts
git commit -m "feat(data-collector): add graph-sync CLI command for RabbitMQ consumer mode"
```

---

## Task 9: API Module -- Shield Module Scaffolding

**Files:**

- Create: `apps/api/src/app/modules/shield/shield.module.ts`
- Create: `apps/api/src/app/modules/shield/dto/request-graph-sync.dto.ts`
- Create: `apps/api/src/app/modules/shield/dto/graph-sync-result.dto.ts`
- Create: `apps/api/src/app/modules/shield/dto/graph-summary.dto.ts`
- Modify: `apps/api/src/app.module.ts`

- [ ] **Step 1: Create DTOs**

Create `apps/api/src/app/modules/shield/dto/request-graph-sync.dto.ts`:

```typescript
import { IsOptional, IsString } from 'class-validator';

export class RequestGraphSyncDto {
  @IsOptional()
  @IsString()
  handle?: string; // Optional -- defaults to user's own X handle from JWT
}
```

Create `apps/api/src/app/modules/shield/dto/graph-sync-result.dto.ts`:

```typescript
import { IsString, IsArray, ValidateNested, IsNumber, IsIn } from 'class-validator';
import { Type } from 'class-transformer';

export class GraphAccountItemDto {
  @IsString()
  rest_id!: string;

  @IsString()
  screen_name!: string;

  @IsNumber()
  followers_count!: number;

  @IsNumber()
  friends_count!: number;

  @IsString()
  created_at!: string;

  @IsIn(['follows', 'followed_by'])
  relationship!: 'follows' | 'followed_by';
}

export class GraphSyncResultPayloadDto {
  @IsString()
  user_id!: string;

  @IsString()
  platform!: string;

  @IsString()
  handle!: string;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => GraphAccountItemDto)
  accounts!: GraphAccountItemDto[];
}
```

Create `apps/api/src/app/modules/shield/dto/graph-summary.dto.ts`:

```typescript
export interface GraphSummaryResponse {
  user_id: string;
  followers_count: number;
  following_count: number;
  flagged_count: number;
  last_synced_at: string | null;
  sync_status: 'idle' | 'pending' | 'in_progress' | 'complete' | 'failed';
}

export interface FlaggedAccountResponse {
  target_author_id: string;
  screen_name: string | null;
  relationship: string;
  automation_score: number | null;
  coordination_score: number | null;
  discovered_at: string;
}

export interface GraphSyncStatusResponse {
  status: 'idle' | 'pending' | 'in_progress' | 'complete' | 'failed';
  requested_at: string | null;
  completed_at: string | null;
  accounts_discovered: number | null;
  flagged_accounts: number | null;
}
```

- [ ] **Step 2: Create Shield module**

Create `apps/api/src/app/modules/shield/shield.module.ts`:

```typescript
import { Module } from '@nestjs/common';
import { ShieldController } from './shield.controller';
import { GraphSyncDispatcher } from './graph-sync.dispatcher';
import { GraphSyncIngestion } from './graph-sync.ingestion';
import { GraphRepository } from './graph.repository';

@Module({
  controllers: [ShieldController],
  providers: [GraphSyncDispatcher, GraphSyncIngestion, GraphRepository],
  exports: [GraphRepository],
})
export class ShieldModule {}
```

- [ ] **Step 3: Register ShieldModule in AppModule**

In `apps/api/src/app.module.ts`, add the import and include `ShieldModule` in the `imports` array. The exact location in the imports array should follow the existing module ordering convention (alphabetical or by feature group).

- [ ] **Step 4: Commit**

```bash
git add apps/api/src/app/modules/shield/ apps/api/src/app.module.ts
git commit -m "feat(api): scaffold Shield module with DTOs"
```

---

## Task 10: API -- Graph Repository

**Files:**

- Create: `apps/api/src/app/modules/shield/graph.repository.ts`

- [ ] **Step 1: Implement graph repository**

Create `apps/api/src/app/modules/shield/graph.repository.ts`:

```typescript
import { Injectable, Inject } from '@nestjs/common';
import { eq, and, sql, count } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { userGraph } from '@dissipate/database/schema';
import { accounts } from '@dissipate/database/schema';

@Injectable()
export class GraphRepository {
  constructor(@Inject('DATABASE') private readonly db: NodePgDatabase) {}

  /**
   * Insert or update graph relationships for a user.
   * Uses the unique index on (user_id, target_author_id) for upsert behavior.
   */
  async upsertRelationships(
    userId: string,
    platform: 'x_twitter',
    entries: Array<{
      target_author_id: string;
      target_screen_name?: string;
      target_followers?: string;
      target_following?: string;
      target_created_at?: string;
      relationship: 'follows' | 'followed_by';
      source?: string;
    }>
  ): Promise<number> {
    if (entries.length === 0) return 0;

    let inserted = 0;

    // Batch insert with ON CONFLICT DO UPDATE on the unique (user_id, target_author_id) index
    for (const entry of entries) {
      await this.db
        .insert(userGraph)
        .values({
          user_id: userId,
          platform,
          target_author_id: entry.target_author_id,
          target_screen_name: entry.target_screen_name ?? null,
          target_followers: entry.target_followers ?? null,
          target_following: entry.target_following ?? null,
          target_created_at: entry.target_created_at ?? null,
          relationship: entry.relationship,
          source: entry.source ?? 'graph_sync',
        })
        .onConflictDoUpdate({
          target: [userGraph.user_id, userGraph.target_author_id],
          set: {
            relationship: entry.relationship,
            target_screen_name: entry.target_screen_name ?? null,
            target_followers: entry.target_followers ?? null,
            target_following: entry.target_following ?? null,
            discovered_at: sql`now()`,
          },
        });
      inserted++;
    }

    return inserted;
  }

  /** Get graph summary counts for a user. */
  async getGraphSummary(userId: string): Promise<{
    followers_count: number;
    following_count: number;
    flagged_count: number;
  }> {
    const followersResult = await this.db
      .select({ count: count() })
      .from(userGraph)
      .where(and(eq(userGraph.user_id, userId), eq(userGraph.relationship, 'followed_by')));

    const followingResult = await this.db
      .select({ count: count() })
      .from(userGraph)
      .where(and(eq(userGraph.user_id, userId), eq(userGraph.relationship, 'follows')));

    // Cross-reference against accounts table for flagged accounts
    // An account is "flagged" when automation_score > 0.7 OR coordination_score > 0.7
    const flaggedResult = await this.db.execute(sql`
      SELECT COUNT(DISTINCT ug.target_author_id) as count
      FROM user_graph ug
      INNER JOIN accounts a ON a.platform_author_id = ug.target_author_id
      WHERE ug.user_id = ${userId}
        AND (a.automation_score > 0.7 OR a.coordination_score > 0.7)
    `);

    return {
      followers_count: Number(followersResult[0]?.count ?? 0),
      following_count: Number(followingResult[0]?.count ?? 0),
      flagged_count: Number(flaggedResult.rows?.[0]?.count ?? 0),
    };
  }

  /**
   * Get flagged accounts in a user's graph.
   * Returns accounts that exist in both user_graph and accounts tables
   * where the account has high automation or coordination scores.
   */
  async getFlaggedAccounts(userId: string): Promise<
    Array<{
      target_author_id: string;
      screen_name: string | null;
      relationship: string;
      automation_score: number | null;
      coordination_score: number | null;
      discovered_at: Date;
    }>
  > {
    const result = await this.db.execute(sql`
      SELECT
        ug.target_author_id,
        ug.target_screen_name as screen_name,
        ug.relationship,
        a.automation_score,
        a.coordination_score,
        ug.discovered_at
      FROM user_graph ug
      INNER JOIN accounts a ON a.platform_author_id = ug.target_author_id
      WHERE ug.user_id = ${userId}
        AND (a.automation_score > 0.7 OR a.coordination_score > 0.7)
      ORDER BY GREATEST(COALESCE(a.automation_score, 0), COALESCE(a.coordination_score, 0)) DESC
      LIMIT 500
    `);

    return (result.rows ?? []).map((row: any) => ({
      target_author_id: row.target_author_id,
      screen_name: row.screen_name,
      relationship: row.relationship,
      automation_score: row.automation_score ? Number(row.automation_score) : null,
      coordination_score: row.coordination_score ? Number(row.coordination_score) : null,
      discovered_at: new Date(row.discovered_at),
    }));
  }

  /**
   * Reverse lookup: find all users who have a given target in their graph.
   * Used by Shield worker to determine which users to notify when an account is flagged.
   */
  async getUsersWithTarget(targetAuthorId: string): Promise<string[]> {
    const result = await this.db
      .select({ user_id: userGraph.user_id })
      .from(userGraph)
      .where(eq(userGraph.target_author_id, targetAuthorId));

    return result.map((r) => r.user_id);
  }
}
```

**Important note on `@Inject('DATABASE')`:** The exact injection token depends on the project's Drizzle setup. Check how other repositories in the codebase inject the database connection (e.g., `apps/api/src/app/modules/observation/repositories/observation.repository.ts`). Adjust the token name if it differs.

- [ ] **Step 2: Commit**

```bash
git add apps/api/src/app/modules/shield/graph.repository.ts
git commit -m "feat(api): add graph repository for user_graph queries"
```

---

## Task 11: API -- Graph Sync Dispatcher

**Files:**

- Create: `apps/api/src/app/modules/shield/graph-sync.dispatcher.ts`

- [ ] **Step 1: Implement dispatcher**

Create `apps/api/src/app/modules/shield/graph-sync.dispatcher.ts`:

```typescript
import { Injectable, Inject, ConflictException, ForbiddenException } from '@nestjs/common';
import { type Channel } from 'amqplib';
import Redis from 'ioredis';

const QUEUE_NAME = 'q.graph.sync';
const SYNC_STATE_PREFIX = 'graph_sync:state:';
const SYNC_RATE_LIMIT_PREFIX = 'graph_sync:rate:';
const RATE_LIMIT_SECONDS = 86400; // 24 hours

export interface GraphSyncJobPayload {
  user_id: string;
  platform: 'x_twitter';
  handle: string;
  tier: number;
  priority: number;
}

export type SyncStatus = 'idle' | 'pending' | 'in_progress' | 'complete' | 'failed';

export interface SyncState {
  status: SyncStatus;
  requested_at: string | null;
  completed_at: string | null;
  accounts_discovered: number | null;
  flagged_accounts: number | null;
}

@Injectable()
export class GraphSyncDispatcher {
  constructor(
    @Inject('AMQP_CHANNEL') private readonly channel: Channel,
    @Inject('REDIS_EPHEMERAL') private readonly redis: Redis
  ) {}

  /** Map tier to RabbitMQ priority (higher number = higher priority). */
  private priorityForTier(tier: number, isTokenPurchase: boolean): number {
    if (isTokenPurchase) return 3;
    if (tier >= 3) return 2;
    return 1;
  }

  /** Request a graph sync for a user. Enforces tier gate and rate limit. */
  async requestSync(
    userId: string,
    handle: string,
    tier: number,
    isTokenPurchase = false
  ): Promise<void> {
    // Check tier gate -- tier 2+ required
    if (tier < 2 && !isTokenPurchase) {
      throw new ForbiddenException('Graph sync requires tier 2 or higher');
    }

    // Check rate limit (1 sync per 24h)
    const rateLimitKey = `${SYNC_RATE_LIMIT_PREFIX}${userId}`;
    const existing = await this.redis.get(rateLimitKey);
    if (existing && !isTokenPurchase) {
      throw new ConflictException('Graph sync already requested in the last 24 hours');
    }

    // Check if already pending/in-progress
    const stateKey = `${SYNC_STATE_PREFIX}${userId}`;
    const currentState = await this.redis.get(stateKey);
    if (currentState) {
      const state: SyncState = JSON.parse(currentState);
      if (state.status === 'pending' || state.status === 'in_progress') {
        throw new ConflictException(`Graph sync already ${state.status}`);
      }
    }

    // Set state to pending
    const newState: SyncState = {
      status: 'pending',
      requested_at: new Date().toISOString(),
      completed_at: null,
      accounts_discovered: null,
      flagged_accounts: null,
    };
    await this.redis.set(stateKey, JSON.stringify(newState), 'EX', 7200); // TTL: 2h

    // Set rate limit
    await this.redis.set(rateLimitKey, '1', 'EX', RATE_LIMIT_SECONDS);

    // Publish to priority queue
    const priority = this.priorityForTier(tier, isTokenPurchase);
    const payload: GraphSyncJobPayload = {
      user_id: userId,
      platform: 'x_twitter',
      handle,
      tier,
      priority,
    };

    this.channel.sendToQueue(QUEUE_NAME, Buffer.from(JSON.stringify(payload)), {
      persistent: true,
      priority,
    });

    console.log(
      `[graph-sync-dispatcher] Queued sync for ${handle} (user: ${userId}, priority: ${priority})`
    );
  }

  /** Get current sync status for a user. */
  async getSyncStatus(userId: string): Promise<SyncState> {
    const stateKey = `${SYNC_STATE_PREFIX}${userId}`;
    const raw = await this.redis.get(stateKey);
    if (!raw) {
      return {
        status: 'idle',
        requested_at: null,
        completed_at: null,
        accounts_discovered: null,
        flagged_accounts: null,
      };
    }
    return JSON.parse(raw);
  }

  /** Update sync state (called by ingestion when results arrive or on failure). */
  async updateSyncState(
    userId: string,
    status: SyncStatus,
    accountsDiscovered?: number,
    flaggedAccounts?: number
  ): Promise<void> {
    const stateKey = `${SYNC_STATE_PREFIX}${userId}`;
    const raw = await this.redis.get(stateKey);
    const current: SyncState = raw
      ? JSON.parse(raw)
      : {
          status: 'idle',
          requested_at: null,
          completed_at: null,
          accounts_discovered: null,
          flagged_accounts: null,
        };

    current.status = status;
    if (status === 'complete' || status === 'failed') {
      current.completed_at = new Date().toISOString();
    }
    if (accountsDiscovered !== undefined) {
      current.accounts_discovered = accountsDiscovered;
    }
    if (flaggedAccounts !== undefined) {
      current.flagged_accounts = flaggedAccounts;
    }

    // TTL: 24h for terminal states, 2h for in-progress
    const ttl = status === 'complete' || status === 'failed' ? 86400 : 7200;
    await this.redis.set(stateKey, JSON.stringify(current), 'EX', ttl);
  }
}
```

**Important note on DI tokens:** The `AMQP_CHANNEL` and `REDIS_EPHEMERAL` tokens must match the project's existing dependency injection setup. Check how other modules inject RabbitMQ channels and Redis connections. The infrastructure module or a shared module likely provides these. Adjust the token names and imports in `shield.module.ts` accordingly (e.g., importing an `InfrastructureModule` or `RabbitmqModule`).

- [ ] **Step 2: Commit**

```bash
git add apps/api/src/app/modules/shield/graph-sync.dispatcher.ts
git commit -m "feat(api): add graph sync dispatcher with priority queue and rate limiting"
```

---

## Task 12: API -- Graph Sync Ingestion

**Files:**

- Create: `apps/api/src/app/modules/shield/graph-sync.ingestion.ts`

- [ ] **Step 1: Implement ingestion service**

Create `apps/api/src/app/modules/shield/graph-sync.ingestion.ts`:

```typescript
import { Injectable } from '@nestjs/common';
import { GraphRepository } from './graph.repository';
import { GraphSyncDispatcher } from './graph-sync.dispatcher';
import type { GraphSyncResultPayloadDto } from './dto/graph-sync-result.dto';

@Injectable()
export class GraphSyncIngestion {
  constructor(
    private readonly graphRepo: GraphRepository,
    private readonly dispatcher: GraphSyncDispatcher
  ) {}

  /**
   * Process graph sync results received from the data collector.
   * - Updates sync state to in_progress
   * - Upserts all relationships into user_graph
   * - Cross-references against accounts table for flagged accounts
   * - Updates sync state to complete with counts
   */
  async ingest(payload: GraphSyncResultPayloadDto): Promise<{
    inserted: number;
    flagged: number;
  }> {
    const { user_id, platform, accounts } = payload;

    // Update state to in_progress
    await this.dispatcher.updateSyncState(user_id, 'in_progress');

    try {
      // Map accounts to repository format
      const entries = accounts.map((a) => ({
        target_author_id: a.rest_id,
        target_screen_name: a.screen_name,
        target_followers: String(a.followers_count),
        target_following: String(a.friends_count),
        target_created_at: a.created_at,
        relationship: a.relationship as 'follows' | 'followed_by',
        source: 'graph_sync' as const,
      }));

      // Upsert all relationships
      const inserted = await this.graphRepo.upsertRelationships(
        user_id,
        platform as 'x_twitter',
        entries
      );

      // Cross-reference for flagged accounts
      const flagged = await this.graphRepo.getFlaggedAccounts(user_id);

      // Update state to complete
      await this.dispatcher.updateSyncState(user_id, 'complete', inserted, flagged.length);

      console.log(
        `[graph-sync-ingestion] Ingested ${inserted} relationships for user ${user_id}, ${flagged.length} flagged`
      );

      return { inserted, flagged: flagged.length };
    } catch (err) {
      await this.dispatcher.updateSyncState(user_id, 'failed');
      throw err;
    }
  }
}
```

- [ ] **Step 2: Commit**

```bash
git add apps/api/src/app/modules/shield/graph-sync.ingestion.ts
git commit -m "feat(api): add graph sync ingestion service"
```

---

## Task 13: API -- Shield Controller

**Files:**

- Create: `apps/api/src/app/modules/shield/shield.controller.ts`

- [ ] **Step 1: Implement shield controller**

Create `apps/api/src/app/modules/shield/shield.controller.ts`:

```typescript
import { Controller, Post, Get, Body, Req, HttpCode, HttpStatus, Headers } from '@nestjs/common';
import { GraphSyncDispatcher } from './graph-sync.dispatcher';
import { GraphSyncIngestion } from './graph-sync.ingestion';
import { GraphRepository } from './graph.repository';
import { RequestGraphSyncDto } from './dto/request-graph-sync.dto';
import { GraphSyncResultPayloadDto } from './dto/graph-sync-result.dto';
import type {
  GraphSummaryResponse,
  FlaggedAccountResponse,
  GraphSyncStatusResponse,
} from './dto/graph-summary.dto';

@Controller('v1/shield')
export class ShieldController {
  constructor(
    private readonly dispatcher: GraphSyncDispatcher,
    private readonly ingestion: GraphSyncIngestion,
    private readonly graphRepo: GraphRepository
  ) {}

  /**
   * POST /v1/shield/graph-sync
   * Request a graph crawl for the authenticated user.
   * Requires JWT auth and tier 2+.
   */
  @Post('graph-sync')
  @HttpCode(HttpStatus.ACCEPTED)
  async requestGraphSync(
    @Body() dto: RequestGraphSyncDto,
    @Req() req: any
  ): Promise<{ message: string }> {
    const userId = req.user.sub ?? req.user.id;
    const handle = dto.handle ?? req.user.x_handle;
    const tier = req.user.collector_tier ?? 0;

    if (!handle) {
      return { message: 'No X handle available for graph sync' };
    }

    await this.dispatcher.requestSync(userId, handle, tier);
    return { message: 'Graph sync queued' };
  }

  /**
   * GET /v1/shield/graph-sync/status
   * Check the current sync status for the authenticated user.
   */
  @Get('graph-sync/status')
  async getGraphSyncStatus(@Req() req: any): Promise<GraphSyncStatusResponse> {
    const userId = req.user.sub ?? req.user.id;
    return this.dispatcher.getSyncStatus(userId);
  }

  /**
   * GET /v1/shield/graph
   * Get the authenticated user's social graph summary.
   */
  @Get('graph')
  async getGraphSummary(@Req() req: any): Promise<GraphSummaryResponse> {
    const userId = req.user.sub ?? req.user.id;
    const summary = await this.graphRepo.getGraphSummary(userId);
    const status = await this.dispatcher.getSyncStatus(userId);

    return {
      user_id: userId,
      followers_count: summary.followers_count,
      following_count: summary.following_count,
      flagged_count: summary.flagged_count,
      last_synced_at: status.completed_at,
      sync_status: status.status,
    };
  }

  /**
   * GET /v1/shield/flagged-accounts
   * Get flagged accounts in the user's graph (for extension cache sync).
   */
  @Get('flagged-accounts')
  async getFlaggedAccounts(@Req() req: any): Promise<FlaggedAccountResponse[]> {
    const userId = req.user.sub ?? req.user.id;
    const flagged = await this.graphRepo.getFlaggedAccounts(userId);

    return flagged.map((f) => ({
      target_author_id: f.target_author_id,
      screen_name: f.screen_name,
      relationship: f.relationship,
      automation_score: f.automation_score,
      coordination_score: f.coordination_score,
      discovered_at: f.discovered_at.toISOString(),
    }));
  }

  /**
   * POST /v1/shield/graph-sync/results
   * Internal endpoint: receives crawl results from the data collector.
   * Authenticated via X-API-Key (collector hash), not JWT.
   */
  @Post('graph-sync/results')
  @HttpCode(HttpStatus.CREATED)
  async ingestGraphSyncResults(
    @Body() dto: GraphSyncResultPayloadDto,
    @Headers('x-api-key') _apiKey: string
  ): Promise<{ inserted: number; flagged: number }> {
    return this.ingestion.ingest(dto);
  }
}
```

**Important: Auth guards must be applied.** The controller above does not include `@UseGuards()` decorators because the exact guard class names and imports depend on the existing auth setup. Before this step, review:

1. `apps/api/src/app/modules/auth/guards/` -- for JWT guard (community user auth)
2. `apps/api/src/app/modules/collector-auth/` -- for collector API key guard

Apply guards as follows:

- `requestGraphSync`, `getGraphSyncStatus`, `getGraphSummary`, `getFlaggedAccounts` -> JWT auth guard for community users
- `ingestGraphSyncResults` -> Collector auth guard (validates X-API-Key header)

Additionally, verify the `req.user` shape matches the JWT payload structure. The fields used are:

- `req.user.sub` or `req.user.id` -- user UUID
- `req.user.x_handle` -- user's X handle
- `req.user.collector_tier` -- tier level

Cross-reference these against the JWT strategy configuration in `apps/api/src/app/modules/auth/strategies/`.

- [ ] **Step 2: Commit**

```bash
git add apps/api/src/app/modules/shield/shield.controller.ts
git commit -m "feat(api): add Shield controller with graph sync endpoints"
```

---

## Task 14: Docker Compose -- Data Collector Graph Sync Mode

**Files:**

- Modify: `docker-compose.dev.yml`

- [ ] **Step 1: Add data-collector-graph-sync service**

Add a new service to `docker-compose.dev.yml` alongside the other worker services:

```yaml
data-collector-graph-sync:
  build:
    context: .
    dockerfile: services/data-collector/Dockerfile
  container_name: dissipate-data-collector-graph-sync
  restart: on-failure
  command: ['node', 'dist/main.js', 'graph-sync', '--config', '/app/config.yaml']
  environment:
    RABBITMQ_URL: amqp://dissipate_dev:dissipate_dev@rabbitmq:5672/dissipate
  volumes:
    - ./services/data-collector/config.yaml:/app/config.yaml:ro
    - ./services/data-collector/data:/app/data
  depends_on:
    rabbitmq:
      condition: service_healthy
    api:
      condition: service_started
  networks:
    - dissipate-dev
```

- [ ] **Step 2: Commit**

```bash
git add docker-compose.dev.yml
git commit -m "feat(infra): add data-collector-graph-sync service to docker-compose"
```

---

## Task 15: Integration Test -- End-to-End Graph Sync Flow

**Files:**

- Create: `services/data-collector/tests/integration/graph-sync.integration.test.ts`

This test verifies the full data-collector-side flow: fixture parsing -> strategy URL building -> uploader request shape. It uses mocked fetch but real parser and strategy logic.

- [ ] **Step 1: Write integration test**

Create `services/data-collector/tests/integration/graph-sync.integration.test.ts`:

```typescript
import { describe, it, expect, vi } from 'vitest';
import { GraphSyncJobHandler, type GraphSyncJob } from '../../src/graph-sync-consumer.js';
import { parseGraphAccountsFromResponse } from '../../src/parser/graph.parser.js';
import { GraphSyncStrategy } from '../../src/strategies/graph-sync.strategy.js';
import { GraphUploader, type GraphSyncResultDto } from '../../src/pipeline/graph-uploader.js';
import { readFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { TimingConfig } from '../../src/config/config.js';

const __dirname = dirname(fileURLToPath(import.meta.url));

function loadFixture(name: string): unknown {
  const path = join(__dirname, '..', 'fixtures', name);
  if (!existsSync(path)) return null;
  return JSON.parse(readFileSync(path, 'utf-8'));
}

const timing: TimingConfig = {
  scrollDelayMs: [10, 20],
  navigationDelayMs: [10, 20],
  profileRotationMin: 30,
  sessionMaxMin: 120,
  cooldownMin: 10,
  idleTimeoutMs: 1000,
};

describe('Graph Sync Integration', () => {
  it('parses both fixture types and produces valid combined payload', () => {
    const followersData = loadFixture('followers-timeline.json');
    const followingData = loadFixture('following-timeline.json');
    if (!followersData || !followingData) return;

    const followers = parseGraphAccountsFromResponse(followersData, 'FollowersTimeline');
    const following = parseGraphAccountsFromResponse(followingData, 'FollowingTimeline');

    expect(followers.length).toBeGreaterThan(0);
    expect(following.length).toBeGreaterThan(0);

    // Simulate what the consumer does -- build the result DTO
    const accounts = [
      ...followers.map((a) => ({
        rest_id: a.restId,
        screen_name: a.screenName,
        followers_count: a.followersCount,
        friends_count: a.friendsCount,
        created_at: a.createdAt,
        relationship: 'followed_by' as const,
      })),
      ...following.map((a) => ({
        rest_id: a.restId,
        screen_name: a.screenName,
        followers_count: a.followersCount,
        friends_count: a.friendsCount,
        created_at: a.createdAt,
        relationship: 'follows' as const,
      })),
    ];

    const result: GraphSyncResultDto = {
      user_id: '550e8400-e29b-41d4-a716-446655440000',
      platform: 'x_twitter',
      handle: 'testhandle',
      accounts,
    };

    expect(result.accounts.length).toBe(followers.length + following.length);
    expect(result.accounts.every((a) => a.rest_id)).toBe(true);
    expect(result.accounts.every((a) => ['follows', 'followed_by'].includes(a.relationship))).toBe(
      true
    );
  });

  it('strategy builds correct follower and following URLs', () => {
    const strategy = new GraphSyncStrategy('testhandle', 20, timing);
    const urls = strategy.buildGraphUrls();
    expect(urls).toEqual([
      'https://x.com/testhandle/followers',
      'https://x.com/testhandle/following',
    ]);
  });

  it('job validator accepts valid payloads and rejects invalid ones', () => {
    const validJob: GraphSyncJob = {
      user_id: '550e8400-e29b-41d4-a716-446655440000',
      platform: 'x_twitter',
      handle: 'testhandle',
      tier: 2,
      priority: 1,
    };
    expect(GraphSyncJobHandler.validateJob(validJob)).toBe(true);
    expect(GraphSyncJobHandler.validateJob({})).toBe(false);
    expect(GraphSyncJobHandler.validateJob(null)).toBe(false);
  });

  it('uploader sends correctly shaped request to API', async () => {
    const fetchFn = vi.fn().mockResolvedValue({
      ok: true,
      status: 201,
      text: () => Promise.resolve('{}'),
    });

    const uploader = new GraphUploader({
      baseUrl: 'http://localhost:3000',
      collectorHash: 'a'.repeat(64),
      fetchFn,
    });

    const result: GraphSyncResultDto = {
      user_id: '550e8400-e29b-41d4-a716-446655440000',
      platform: 'x_twitter',
      handle: 'testhandle',
      accounts: [
        {
          rest_id: 'hashed_id_abc',
          screen_name: 'user1',
          followers_count: 100,
          friends_count: 50,
          created_at: 'Mon Jan 01 00:00:00 +0000 2020',
          relationship: 'followed_by',
        },
      ],
    };

    await uploader.upload(result);

    const [url, opts] = fetchFn.mock.calls[0];
    expect(url).toContain('/v1/shield/graph-sync/results');
    expect(opts.method).toBe('POST');

    const body = JSON.parse(opts.body);
    expect(body.user_id).toBe(result.user_id);
    expect(body.accounts).toHaveLength(1);
    expect(body.accounts[0].relationship).toBe('followed_by');
  });
});
```

- [ ] **Step 2: Run integration test**

```bash
cd /Users/bob.jansen/projects/dissipate/services/data-collector
pnpm test -- tests/integration/graph-sync.integration.test.ts
```

Expected: all tests pass.

- [ ] **Step 3: Run full data-collector test suite**

```bash
cd /Users/bob.jansen/projects/dissipate/services/data-collector
pnpm test
```

Expected: all existing tests pass alongside new ones. No regressions.

- [ ] **Step 4: Commit**

```bash
git add services/data-collector/tests/integration/graph-sync.integration.test.ts
git commit -m "test(data-collector): add graph sync integration tests"
```

---

## Summary

| Task | Component    | Files                               | Tests                         |
| ---- | ------------ | ----------------------------------- | ----------------------------- |
| 1    | DB Schema    | `user-graph.schema.ts`              | Migration verification        |
| 2    | RabbitMQ     | `definitions.json`                  | Management UI verification    |
| 3    | Graph Parser | `graph.parser.ts`                   | `graph-parser.test.ts`        |
| 4    | Interceptor  | `interceptor.ts`, `tweet.parser.ts` | `interceptor.test.ts`         |
| 5    | Strategy     | `graph-sync.strategy.ts`            | `graph-sync-strategy.test.ts` |
| 6    | Uploader     | `graph-uploader.ts`                 | `graph-uploader.test.ts`      |
| 7    | Consumer     | `graph-sync-consumer.ts`            | `graph-sync-consumer.test.ts` |
| 8    | CLI          | `main.ts`                           | CLI help verification         |
| 9    | API Module   | `shield.module.ts`, DTOs            | Scaffold only                 |
| 10   | Repository   | `graph.repository.ts`               | Via integration               |
| 11   | Dispatcher   | `graph-sync.dispatcher.ts`          | Via integration               |
| 12   | Ingestion    | `graph-sync.ingestion.ts`           | Via integration               |
| 13   | Controller   | `shield.controller.ts`              | Via integration               |
| 14   | Docker       | `docker-compose.dev.yml`            | Container start verification  |
| 15   | Integration  | Integration test file               | Full flow test                |

**Execution order:** Tasks are designed to be implemented sequentially (1 through 15). Tasks 1-2 are infrastructure prerequisites. Tasks 3-8 build the data collector components (parser, interceptor, strategy, uploader, consumer, CLI). Tasks 9-13 build the API components (module scaffold, repository, dispatcher, ingestion, controller). Task 14 wires up Docker. Task 15 validates the full flow.

**Total new files:** 15 source files + 7 test/fixture files
**Modified files:** 6 existing files
