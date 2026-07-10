import { z } from 'zod';

// ── Observation batch ─────────────────────────────────────────────────────────

export const RawObservationSchema = z
  .object({
    platform: z.string(),
    platform_post_id: z.string().min(1),
    platform_author_id: z.string().min(1),
    observed_at: z.string(),
    obs_type: z.string(),
    raw_text: z.string(),
    text_length: z.number().int().min(0),
    language: z.string().optional(),
    likes: z.number().int().min(0),
    reposts: z.number().int().min(0),
    replies: z.number().int().min(0),
    quotes: z.number().int().min(0),
    views: z.number().int().min(0),
    bookmarks: z.number().int().min(0),
    hashtags: z.array(z.string()),
    urls: z.array(z.string()),
    media_count: z.number().int().min(0),
    has_url: z.boolean(),
    has_media: z.boolean(),
    cascade_depth: z.number().int().min(0),
    collector_session_id: z.string().min(1),
  })
  .passthrough(); // Allow extra fields (cascade_root_id, reply_to_id, etc.)

export const ObservationBatchMessage = z.object({
  type: z.literal('OBSERVATION_BATCH'),
  payload: z.array(RawObservationSchema),
});

// ── Tier management ───────────────────────────────────────────────────────────

export const SetTierMessage = z.object({
  type: z.literal('SET_TIER'),
  payload: z.union([z.literal(1), z.literal(2), z.literal(3)]),
});

// ── RPC ───────────────────────────────────────────────────────────────────────

export const RpcMessage = z.object({
  type: z.literal('RPC'),
  payload: z.object({
    method: z.string().min(1),
    params: z.record(z.unknown()).optional(),
  }),
});

// ── Debug / identity ──────────────────────────────────────────────────────────

export const LookupIdentityMessage = z.object({
  type: z.literal('LOOKUP_IDENTITY'),
  payload: z.object({
    hash: z.string().min(1),
  }),
});

export const BulkLookupIdentitiesMessage = z.object({
  type: z.literal('BULK_LOOKUP_IDENTITIES'),
  payload: z.object({
    hashes: z.array(z.string().min(1)),
  }),
});

// ── Simple payloads ───────────────────────────────────────────────────────────

export const SetApiBaseUrlMessage = z.object({
  type: z.literal('SET_API_BASE_URL'),
  payload: z.string().url(),
});

export const SetDebugMessage = z.object({
  type: z.literal('SET_DEBUG_MODE'),
  payload: z.boolean(),
});

export const SetJwtTokenMessage = z.object({
  type: z.literal('SET_JWT_TOKEN'),
  payload: z.string().min(1),
});

// ── Shield messages ───────────────────────────────────────────────────────────

export const ShieldCheckAccountMessage = z.object({
  type: z.literal('SHIELD_CHECK_ACCOUNT'),
  payload: z.object({
    handle: z.string().min(1),
  }),
});

export const ShieldCheckAccountsBulkMessage = z.object({
  type: z.literal('SHIELD_CHECK_ACCOUNTS_BULK'),
  payload: z.object({
    handles: z.array(z.string().min(1)),
  }),
});

export const ShieldReportInteractionMessage = z.object({
  type: z.literal('SHIELD_REPORT_INTERACTION'),
  payload: z.object({
    platform: z.string(),
    target_author_id_hash: z.string(),
    target_post_id_hash: z.string(),
    interaction_type: z.string(),
    observed_at: z.string(),
  }),
});

export const ShieldLookupScoresMessage = z.object({
  type: z.literal('SHIELD_LOOKUP_SCORES'),
  payload: z.object({
    authorId: z.string().min(1),
  }),
});

export const ShieldCountIdenticalMessage = z.object({
  type: z.literal('SHIELD_COUNT_IDENTICAL'),
  payload: z.object({
    authorId: z.string().min(1),
    textHash: z.string().min(1),
  }),
});

export const ShieldAuditLogMessage = z.object({
  type: z.literal('SHIELD_AUDIT_LOG'),
  payload: z.object({
    events: z.array(
      z.object({
        post_id: z.string(),
        rule_id: z.string(),
        rule_type: z.string(),
        action: z.string(),
        matched_value: z.string(),
      })
    ),
  }),
});

// ── Schema map for validated message types ────────────────────────────────────

/**
 * Map of message type -> Zod schema for types that require validation.
 * Critical paths (OBSERVATION_BATCH, SET_TIER, RPC) are validated in the
 * message router; others can be validated on demand.
 */
export const MESSAGE_SCHEMAS: Record<string, z.ZodTypeAny> = {
  OBSERVATION_BATCH: ObservationBatchMessage,
  SET_TIER: SetTierMessage,
  RPC: RpcMessage,
  LOOKUP_IDENTITY: LookupIdentityMessage,
  BULK_LOOKUP_IDENTITIES: BulkLookupIdentitiesMessage,
  SET_API_BASE_URL: SetApiBaseUrlMessage,
  SET_DEBUG_MODE: SetDebugMessage,
  SET_JWT_TOKEN: SetJwtTokenMessage,
  SHIELD_CHECK_ACCOUNT: ShieldCheckAccountMessage,
  SHIELD_CHECK_ACCOUNTS_BULK: ShieldCheckAccountsBulkMessage,
  SHIELD_REPORT_INTERACTION: ShieldReportInteractionMessage,
  SHIELD_LOOKUP_SCORES: ShieldLookupScoresMessage,
  SHIELD_COUNT_IDENTICAL: ShieldCountIdenticalMessage,
  SHIELD_AUDIT_LOG: ShieldAuditLogMessage,
};
