import { z } from 'zod';

import { localKv } from '../local-area';
import { sessionKv } from '../session-area';

// ─── HMAC key bytes ──────────────────────────────────────────────────────────
// Stored as a plain number array for JSON-serializability (ArrayBuffer is not
// JSON-serializable). Readers reconstruct via new Uint8Array(stored).buffer.

const HmacKeyBytesSchema = z.array(z.number().int().min(0).max(255));
export type HmacKeyBytes = z.infer<typeof HmacKeyBytesSchema>;
export const hmacKeyBytesStore = localKv<HmacKeyBytes>('config:hmac-key-bytes', HmacKeyBytesSchema);

// ─── Collector hash ───────────────────────────────────────────────────────────

const CollectorHashSchema = z.string().min(1);
export type CollectorHash = z.infer<typeof CollectorHashSchema>;
export const collectorHashStore = localKv<CollectorHash>(
  'config:collector-hash',
  CollectorHashSchema
);

// ─── Collector ID (public pseudonymous identity) ─────────────────────────────
// The enroll response returns collector_id alongside the secret key; unlike the
// key it is safe to expose to the dashboard (extension-as-login handshake).

const CollectorIdSchema = z.string().min(1);
export type CollectorId = z.infer<typeof CollectorIdSchema>;
export const collectorIdStore = localKv<CollectorId>('config:collector-id', CollectorIdSchema);

// ─── API base URL ─────────────────────────────────────────────────────────────

const ApiBaseUrlSchema = z.string().url();
export type ApiBaseUrl = z.infer<typeof ApiBaseUrlSchema>;
export const apiBaseUrlStore = localKv<ApiBaseUrl>('config:api-base-url', ApiBaseUrlSchema);

// ─── WebSocket gateway URL ───────────────────────────────────────────────────

const WsGatewayUrlSchema = z.string().regex(/^wss?:\/\//);
export type WsGatewayUrl = z.infer<typeof WsGatewayUrlSchema>;
export const wsGatewayUrlStore = localKv<WsGatewayUrl>('config:ws-gateway-url', WsGatewayUrlSchema);

// ─── Dashboard URL ────────────────────────────────────────────────────────────
// Where the "Open Dashboard" connect action points. Local-first default (no
// owned domain yet — placeholder, like the API base and WS gateway URLs).

const DashboardUrlSchema = z.string().url();
export type DashboardUrl = z.infer<typeof DashboardUrlSchema>;
export const dashboardUrlStore = localKv<DashboardUrl>('config:dashboard-url', DashboardUrlSchema);

// ─── JWT token (session-scoped — cleared on browser close) ───────────────────

const JwtTokenSchema = z.string().min(1);
export type JwtToken = z.infer<typeof JwtTokenSchema>;
export const jwtTokenStore = sessionKv<JwtToken>('config:jwt-token', JwtTokenSchema);
