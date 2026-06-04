# Shield Filter v2 — Design Spec

**Date:** 2026-05-20
**Status:** Draft

## Overview

The feed filter engine exists but has gaps: bot scores aren't wired from the local ONNX model, coordination_score and identical_posts rule types are missing, and no audit trail records when rules fire. This spec fixes the engine, adds missing rule types, introduces an audit trail for Shield Insights, and builds a score enrichment pipeline so Tier 2/3 users get server-enhanced detection.

## Goals

- Wire local ONNX bot scores into filter rule evaluation
- Add missing rule types: coordination_score, identical_posts, repost
- Record every rule fire in a local audit log (SQLite)
- Tier 2/3: sync audit events to server for global analytics
- Tier 2/3: pull server-enriched scores back to enhance local filtering
- Power Shield Insights with real data ("protected you from 47 threats today")
- Make the upgrade from Tier 1 → Tier 2 feel tangible (3x more threat coverage)

## Scope

Extension-side changes only (feed-filter.ts, bootstrap.ts, service-worker.ts, local SQLite). Plus one new API endpoint for score sync and one for audit sync.

## Filter Engine Fixes

### Problem 1: Bot scores not wired

`extractFields()` in bootstrap.ts hardcodes `botScore: null`. The extension already runs an ONNX bot scoring model locally — the score is stored in the local SQLite `accounts` table. Fix: look up the account's local score when building fields.

### Problem 2: Missing rule types

The `matchesRule()` switch in feed-filter.ts has no cases for:

- `coordination_score` — threshold comparison against coordination score
- `identical_posts` — count of observations with same text_hash by same author
- `repost` — boolean match on obs_type === 'repost'

### Problem 3: Synchronous extractFields

Adding SQLite lookups (account scores, identical post counts) requires making `extractFields` async. This cascades: `evaluateRules` and `applyFilters` become async. The change is contained — `applyFilters` is already called from an async message handler.

## Changes to feed-filter.ts

### Extended ObservationFields

```typescript
export interface ObservationFields {
  // Existing fields unchanged...
  rawText: string | null;
  botScore: number | null; // NOW: populated from local ONNX or server sync
  accountCreationDate: string | null;
  sourceApp: string | null;
  location: string | null;
  followers: number | null;
  following: number | null;
  hasUrl: boolean;
  hasMedia: boolean;
  likes: number;
  reposts: number;
  views: number;
  hashtags: string[];
  obsType: string | null;
  language: string | null;
  possiblySensitive: boolean;
  platform: string | null;
  // NEW fields:
  coordinationScore: number | null;
  identicalPostCount: number | null;
}
```

### New matchesRule cases

```typescript
case 'coordination_score': {
  if (fields.coordinationScore == null) return false;
  const threshold = parseFloat(rule.value);
  if (Number.isNaN(threshold)) return false;
  if (rule.operator === '>') return fields.coordinationScore > threshold;
  if (rule.operator === '<') return fields.coordinationScore < threshold;
  if (rule.operator === '=') return fields.coordinationScore === threshold;
  return false;
}

case 'identical_posts': {
  if (fields.identicalPostCount == null) return false;
  const threshold = parseInt(rule.value, 10);
  if (Number.isNaN(threshold)) return false;
  if (rule.operator === '>') return fields.identicalPostCount > threshold;
  if (rule.operator === '<') return fields.identicalPostCount < threshold;
  if (rule.operator === '=') return fields.identicalPostCount === threshold;
  return false;
}

case 'repost': {
  if (rule.value.toLowerCase() === 'true') return fields.obsType === 'repost';
  if (rule.value.toLowerCase() === 'false') return fields.obsType !== 'repost';
  return false;
}
```

### Async evaluateRules

```typescript
export async function evaluateRules(fields: ObservationFields): Promise<FilterAction>;
```

Same logic, just async signature to support the async `extractFields`.

## Changes to bootstrap.ts

### Async extractFields

```typescript
async function extractFields(obs: RawObservation): Promise<ObservationFields> {
  // Lookup account scores from local SQLite (enriched by server for Tier 2/3)
  const scores = await sendToSW<AccountScores>('SHIELD_LOOKUP_SCORES', {
    authorId: obs.platform_author_id,
  });

  // Count identical posts by same author with same text hash
  const identicalCount = await sendToSW<number>('SHIELD_COUNT_IDENTICAL', {
    authorId: obs.platform_author_id,
    textHash: obs.text_hash,
  });

  return {
    rawText: obs.raw_text || null,
    botScore: scores?.automation_score ?? null,
    coordinationScore: scores?.coordination_score ?? null,
    identicalPostCount: identicalCount ?? null,
    accountCreationDate: obs.account_creation_date ?? null,
    sourceApp: obs.source_app ?? null,
    location: obs.location ?? null,
    followers: obs.followers ?? null,
    following: obs.following ?? null,
    hasUrl: obs.has_url ?? false,
    hasMedia: obs.has_media ?? false,
    likes: obs.likes ?? 0,
    reposts: obs.reposts ?? 0,
    views: obs.views ?? 0,
    hashtags: obs.hashtags ?? [],
    obsType: obs.obs_type ?? null,
    language: obs.language ?? null,
    possiblySensitive: obs.possibly_sensitive ?? false,
    platform: obs.platform ?? null,
  };
}
```

### Audit logging in applyFilters

After `evaluateRules()` returns `hide` or `flag`, log each match:

```typescript
async function applyFilters(batch: RawObservation[]): Promise<void> {
  const pending: Array<{
    postId: string;
    action: 'hide' | 'flag';
    ruleId: string;
    ruleType: string;
    matchedValue: string;
  }> = [];

  for (const obs of batch) {
    const fields = await extractFields(obs);
    trackObservation(obs.platform_post_id, fields);
    const result = await evaluateRulesDetailed(fields);

    if (result.action === 'hide' || result.action === 'flag') {
      pending.push({
        postId: obs.platform_post_id,
        action: result.action,
        ruleId: result.matchedRule.id,
        ruleType: result.matchedRule.type,
        matchedValue: result.matchedValue,
      });
    }
  }

  // Apply DOM changes
  for (const { postId, action } of pending) {
    if (action === 'hide') hideTweetByPostId(postId);
    else if (action === 'flag') flagTweetByPostId(postId);
  }

  // Log audit events (fire-and-forget to service worker)
  if (pending.length > 0) {
    sendToSW('SHIELD_AUDIT_LOG', {
      events: pending.map((p) => ({
        post_id: p.postId,
        rule_id: p.ruleId,
        rule_type: p.ruleType,
        action: p.action,
        matched_value: p.matchedValue,
      })),
    });
  }
}
```

### evaluateRulesDetailed

New variant that returns which rule matched and what value triggered it:

```typescript
interface FilterResult {
  action: FilterAction;
  matchedRule: FilterRule | null;
  matchedValue: string;
}

async function evaluateRulesDetailed(fields: ObservationFields): Promise<FilterResult>;
```

Same precedence logic (allow > hide > flag), but tracks the winning rule.

## Audit Trail

### Local SQLite table (extension wa-sqlite)

```sql
CREATE TABLE IF NOT EXISTS filter_audit (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  post_id_hash  TEXT NOT NULL,
  rule_id       TEXT NOT NULL,
  rule_type     TEXT NOT NULL,
  action        TEXT NOT NULL,
  matched_value TEXT,
  created_at    TEXT NOT NULL
);

CREATE INDEX idx_audit_date ON filter_audit(created_at);
CREATE INDEX idx_audit_rule ON filter_audit(rule_id, created_at);
```

### Service worker handlers

New message types handled by the service worker:

- `SHIELD_AUDIT_LOG` — batch insert audit events into local SQLite
- `SHIELD_AUDIT_STATS` — query audit stats for Shield Insights panel
  - Returns: `{ threats_blocked_today, accounts_flagged_today, top_rule, total_24h, breakdown_by_type }`

### Shield Insights queries

```sql
-- Threats blocked today
SELECT COUNT(*) FROM filter_audit WHERE action='hide' AND date(created_at)=date('now');

-- Accounts flagged today
SELECT COUNT(DISTINCT post_id_hash) FROM filter_audit WHERE action='flag' AND date(created_at)=date('now');

-- Top rule (last 7 days)
SELECT rule_type, COUNT(*) as cnt FROM filter_audit
WHERE created_at > datetime('now', '-7 days')
GROUP BY rule_type ORDER BY cnt DESC LIMIT 1;

-- Breakdown by type (last 24h)
SELECT rule_type, action, COUNT(*) as cnt FROM filter_audit
WHERE created_at > datetime('now', '-1 day')
GROUP BY rule_type, action ORDER BY cnt DESC;
```

### Tier 2/3: Server audit sync

Periodic batch upload (every 15 minutes) of pseudonymized audit events:

```
POST /v1/shield/audit
{
  events: [{
    post_id_hash: "hmac'd",
    rule_id: "rule-123",
    rule_type: "automation_score",
    action: "hide",
    matched_value: "0.82",
    created_at: "ISO 8601"
  }]
}
```

Server aggregates for global analytics: rule effectiveness across all users, false positive rates, most common threat types.

## Score Enrichment Pipeline (Tier 2/3)

### Pull mechanism

Extension syncs enriched account scores from the server every 5 minutes:

```
GET /v1/shield/account-scores?since={lastSyncISO}
→ { accounts: [{ author_id_hash, automation_score, coordination_score, updated_at }] }
```

Extension upserts into local SQLite `accounts` table. The `extractFields()` function then uses these enriched scores when evaluating filter rules.

### Score resolution

```
botScore = max(localOnnxScore, serverAutomationScore) ?? null
coordinationScore = serverCoordinationScore ?? localCoActionScore ?? null
```

Taking `max()` means the filter is conservative — if either local or server flags it, it gets flagged.

### Tier 1 experience

Local ONNX scores only. When the server would have caught a threat that local missed, Shield Insights can show: "Local detection active — upgrade to Connected for enhanced coverage" (non-intrusive, contextual).

## API Endpoints (New)

| Method | Path                        | Auth | Tier | Purpose                                 |
| ------ | --------------------------- | ---- | ---- | --------------------------------------- |
| GET    | `/v1/shield/account-scores` | JWT  | 2+   | Pull enriched scores since last sync    |
| POST   | `/v1/shield/audit`          | JWT  | 2+   | Batch upload pseudonymized audit events |

Both endpoints are added to the existing Shield NestJS module.

### Account scores endpoint

```typescript
// Query: ?since=ISO8601
// Returns accounts with updated scores since the given timestamp
// Limit: 500 per request, paginated via cursor
{
  accounts: [
    { author_id_hash: string, automation_score: number, coordination_score: number, updated_at: string }
  ],
  cursor: string | null
}
```

### Audit endpoint

```typescript
// Accepts batch of audit events (max 100 per request)
// Pseudonymized — post_id_hash is HMAC'd, no raw text
{
  events: [
    {
      post_id_hash: string,
      rule_id: string,
      rule_type: string,
      action: string,
      matched_value: string,
      created_at: string,
    },
  ];
}
```

Server stores in a `shield_audit_events` table for analytics aggregation.

## Database: shield_audit_events (server-side)

```sql
id               UUID PK DEFAULT gen_random_uuid()
user_id          UUID NOT NULL
post_id_hash     TEXT NOT NULL
rule_id          TEXT NOT NULL
rule_type        TEXT NOT NULL
action           TEXT NOT NULL
matched_value    TEXT
created_at       TIMESTAMPTZ NOT NULL
received_at      TIMESTAMPTZ NOT NULL DEFAULT now()
```

Indexes: `(user_id, created_at)`, `(rule_type, created_at)`, `(created_at)`

## File Changes Summary

### Extension (modify)

- `extension/src/content-scripts/feed-filter.ts` — add coordination_score, identical_posts, repost rule types; make evaluateRules async; add evaluateRulesDetailed
- `extension/src/content-scripts/bootstrap.ts` — async extractFields with SQLite lookups; audit logging in applyFilters
- `extension/src/background/service-worker.ts` — new message handlers: SHIELD_LOOKUP_SCORES, SHIELD_COUNT_IDENTICAL, SHIELD_AUDIT_LOG, SHIELD_AUDIT_STATS, SHIELD_SYNC_SCORES

### Extension (create)

- `extension/src/background/shield-audit.ts` — SQLite audit table creation, insert, query functions
- `extension/src/background/shield-score-sync.ts` — periodic score pull from server (Tier 2/3), upsert to local accounts

### API (modify)

- `apps/api/src/app/modules/shield/shield.controller.ts` — add account-scores and audit endpoints
- `apps/api/src/app/modules/shield/shield.repository.ts` — add score query and audit insert methods

### Database (create)

- `infrastructure/database/schema/shield-audit-events.schema.ts` — server-side audit events table
