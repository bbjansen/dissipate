import { z } from 'zod';

import type { KVStore } from '../kv.contract';
import { localKv } from '../local-area';

// ─── Notification action URL ──────────────────────────────────────────────────
// Each OS notification created by shield-ws.ts stores a corresponding action
// URL entry so the notification click handler can open the correct dashboard
// path. Keys follow the pattern `notif_action_<notifId>` where `notifId` is
// the chrome.notifications ID (e.g. `shield_<entity_id>_<timestamp>`).
//
// The `created` field records the epoch-ms timestamp at creation; entries older
// than NOTIF_ACTION_TTL_MS (5 min) are cleaned up by a periodic alarm.
//
// Readers: shield-ws.ts (handleNotificationClick)
// Writers: shield-ws.ts (showNotification)

const ActionUrlEntrySchema = z.object({
  url: z.string(),
  created: z.number().int().positive(),
});
export type ActionUrlEntry = z.infer<typeof ActionUrlEntrySchema>;

/**
 * Returns a typed KV store for the given notification ID.
 * The storage key is `notif:action-url:<notifId>`.
 *
 * Usage:
 *   const store = actionUrlStore('shield_abc123_1717360000000');
 *   await store.set({ url: '/dashboard/alerts/abc', created: Date.now() });
 *   const entry = await store.get(); // { url, created } | null
 *   await store.remove();
 */
export function actionUrlStore(notifId: string): KVStore<ActionUrlEntry> {
  return localKv<ActionUrlEntry>(
    `notif:action-url:${notifId}`,
    ActionUrlEntrySchema,
  );
}
