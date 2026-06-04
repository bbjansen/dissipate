import { z } from 'zod';

import { localKv } from '../local-area';

// ─── Debug mode flag ──────────────────────────────────────────────────────────
// Readers: config.manager.ts (getDebug), observation-handler.ts, message-router.ts (GET_STATS)
// Writers: config.manager.ts (setDebug)
// When true, the extension logs detailed debug information and stores raw
// hash → handle identity mappings in the SQLite debug_identity_map table.

const DebugEnabledSchema = z.boolean();
export type DebugEnabled = z.infer<typeof DebugEnabledSchema>;
export const debugEnabledStore = localKv<DebugEnabled>(
  'flags:debug',
  DebugEnabledSchema,
);

// ─── Tier upgrade prompt dismissal ───────────────────────────────────────────
// Set to true when the user dismisses the tier-upgrade prompt in the feed
// overlay. Persists across browser sessions so the prompt is not shown again.
// Readers: feed-overlay.ts (FeedOverlayUI constructor)
// Writers: feed-overlay.ts (dismiss button click handler)

const UpgradeDismissedSchema = z.boolean();
export type UpgradeDismissed = z.infer<typeof UpgradeDismissedSchema>;
export const upgradeDismissedStore = localKv<UpgradeDismissed>(
  'flags:upgrade-dismissed',
  UpgradeDismissedSchema,
);
