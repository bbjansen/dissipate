import { z } from 'zod';

import { localKv } from '../local-area';

// ─── Shield broadcast ─────────────────────────────────────────────────────────
// Written by the service worker when a shield_alert WebSocket message arrives.
// Dashboard tabs listen via chrome.storage.onChanged and forward to the page
// via postMessage. The `ts` field allows consumers to detect duplicate replays.
//
// The payload is untyped beyond `type` and `ts` because the broadcast message
// shape is determined by shield-ws.ts and message-router.ts.
//
// Readers: dashboard content-script (via storage.onChanged)
// Writers: message-router.ts (broadcastToDashboard), shield-ws.ts (handleMessage)

const BroadcastSchema = z
  .object({
    type: z.string(),
    ts: z.number(),
  })
  .catchall(z.unknown());
export type Broadcast = z.infer<typeof BroadcastSchema>;
export const broadcastStore = localKv<Broadcast>('notifications:broadcast', BroadcastSchema);

// ─── Filter rules ─────────────────────────────────────────────────────────────
// User-defined rules for filtering observations in the feed.
// Readers: rpc-handler.ts (getSettings), content-scripts/feed-filter.ts
// Writers: rpc-handler.ts (updateSettings)

const FilterRuleSchema = z.object({
  id: z.string(),
  type: z.string(),
  operator: z.string(),
  value: z.string(),
  action: z.enum(['flag', 'hide', 'allow']),
  enabled: z.boolean(),
});
export type FilterRule = z.infer<typeof FilterRuleSchema>;

const FilterRulesSchema = z.array(FilterRuleSchema);
export type FilterRules = z.infer<typeof FilterRulesSchema>;
export const filterRulesStore = localKv<FilterRules>(
  'notifications:filter-rules',
  FilterRulesSchema
);

// ─── Notification settings ────────────────────────────────────────────────────
// Arbitrary notification preference object set and read by the popup/dashboard.
// Kept as a loose schema to avoid churn as the settings surface evolves.
// Readers: rpc-handler.ts (getSettings)
// Writers: rpc-handler.ts (updateSettings)

const NotificationSettingsSchema = z.record(z.unknown());
export type NotificationSettings = z.infer<typeof NotificationSettingsSchema>;
export const notificationSettingsStore = localKv<NotificationSettings>(
  'notifications:settings',
  NotificationSettingsSchema
);
