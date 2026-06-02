import { z } from 'zod';

import { localKv } from '../local-area';
import { sessionKv } from '../session-area';

// ─── HMAC key bytes ──────────────────────────────────────────────────────────
// Stored as a plain number array for JSON-serializability (ArrayBuffer is not
// JSON-serializable). Readers reconstruct via new Uint8Array(stored).buffer.

const HmacKeyBytesSchema = z.array(z.number().int().min(0).max(255));
export type HmacKeyBytes = z.infer<typeof HmacKeyBytesSchema>;
export const hmacKeyBytesStore = localKv<HmacKeyBytes>(
  'config:hmac-key-bytes',
  HmacKeyBytesSchema,
);

// ─── Collector hash ───────────────────────────────────────────────────────────

const CollectorHashSchema = z.string().min(1);
export type CollectorHash = z.infer<typeof CollectorHashSchema>;
export const collectorHashStore = localKv<CollectorHash>(
  'config:collector-hash',
  CollectorHashSchema,
);

// ─── API base URL ─────────────────────────────────────────────────────────────

const ApiBaseUrlSchema = z.string().url();
export type ApiBaseUrl = z.infer<typeof ApiBaseUrlSchema>;
export const apiBaseUrlStore = localKv<ApiBaseUrl>(
  'config:api-base-url',
  ApiBaseUrlSchema,
);

// ─── WebSocket gateway URL ───────────────────────────────────────────────────

const WsGatewayUrlSchema = z.string().regex(/^wss?:\/\//);
export type WsGatewayUrl = z.infer<typeof WsGatewayUrlSchema>;
export const wsGatewayUrlStore = localKv<WsGatewayUrl>(
  'config:ws-gateway-url',
  WsGatewayUrlSchema,
);

// ─── JWT token (session-scoped — cleared on browser close) ───────────────────

const JwtTokenSchema = z.string().min(1);
export type JwtToken = z.infer<typeof JwtTokenSchema>;
export const jwtTokenStore = sessionKv<JwtToken>(
  'config:jwt-token',
  JwtTokenSchema,
);
