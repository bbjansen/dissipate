import { z } from 'zod';

import { localKv } from '../local-area';

// ─── Flagged account cache entry ──────────────────────────────────────────────
// Compact representation stored under screen name keys within the cache object.
// FlaggedAccountCacheEntry from shared/types/shield.types.ts uses abbreviated
// field names to minimise storage size.

const FlaggedAccountCacheEntrySchema = z.object({
  s: z.enum(['critical', 'high', 'medium', 'low']),  // severity
  a: z.number(),                                       // automation_score
  c: z.number(),                                       // coordination_score
  r: z.string(),                                       // reason_summary
  cam: z.array(z.string()),                            // campaign_ids
});

// ─── Flagged accounts cache ───────────────────────────────────────────────────
// Maps lowercased screen names (handles) to compact cache entries.
// Readers: shield-cache.ts (loadCacheFromStorage)
// Writers: shield-cache.ts (saveCacheToStorage)

const FlaggedAccountCacheSchema = z.record(FlaggedAccountCacheEntrySchema);
export type FlaggedAccountCache = z.infer<typeof FlaggedAccountCacheSchema>;
export const flaggedAccountsStore = localKv<FlaggedAccountCache>(
  'shield:cache',
  FlaggedAccountCacheSchema,
);

// ─── Cache last-sync timestamp ────────────────────────────────────────────────
// ISO 8601 string written at the end of each successful cache refresh.
// Readers: (staleness check — currently computed from in-memory lastSyncedAt)
// Writers: shield-cache.ts (saveCacheToStorage)

const CacheLastSyncSchema = z.string().datetime();
export type CacheLastSync = z.infer<typeof CacheLastSyncSchema>;
export const cacheLastSyncStore = localKv<CacheLastSync>(
  'shield:cache-last-sync',
  CacheLastSyncSchema,
);
