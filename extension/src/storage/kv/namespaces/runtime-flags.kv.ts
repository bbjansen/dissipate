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
