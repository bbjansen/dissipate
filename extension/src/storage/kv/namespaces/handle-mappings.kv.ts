import { z } from 'zod';

import { localKv } from '../local-area';

// ─── Hash-to-handle mapping ───────────────────────────────────────────────────
// Maps HMAC-SHA256 hex hashes of platform_author_id values to lowercase screen
// names. Used by the Shield overlay to match server-side hashed IDs against
// DOM-visible handles.
//
// Stored as a plain object (Record<string, string>) — keys are 64-char hex
// strings, values are lowercase screen names.
//
// Readers: handle-resolver.ts (initHandleResolver)
// Writers: handle-resolver.ts (persistMappings)

const HandleMappingsSchema = z.record(z.string());
export type HandleMappings = z.infer<typeof HandleMappingsSchema>;
export const handleMappingsStore = localKv<HandleMappings>(
  'shield:hash-to-handle',
  HandleMappingsSchema,
);
