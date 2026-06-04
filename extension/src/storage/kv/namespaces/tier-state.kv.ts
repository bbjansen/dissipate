import { z } from 'zod';

import { localKv } from '../local-area';

// ─── User tier ────────────────────────────────────────────────────────────────
// Readers: config.manager.ts (getTier), shield-ws.ts (connect), observation-handler.ts
// Writers: config.manager.ts (setTier)

const TierSchema = z.union([z.literal(1), z.literal(2), z.literal(3)]);
export type Tier = z.infer<typeof TierSchema>;
export const tierStore = localKv<Tier>('tier:current', TierSchema);

// ─── Shield enabled flag ──────────────────────────────────────────────────────
// Readers: config.manager.ts (getShieldEnabled), shield-cache.ts, shield-ws.ts
// Writers: config.manager.ts (setShieldEnabled)

const ShieldEnabledSchema = z.boolean();
export type ShieldEnabled = z.infer<typeof ShieldEnabledSchema>;
export const shieldEnabledStore = localKv<ShieldEnabled>(
  'tier:shield-enabled',
  ShieldEnabledSchema,
);

// ─── Shield overlay enabled flag ──────────────────────────────────────────────
// Readers: config.manager.ts (getOverlayEnabled), shield-overlay.ts
// Writers: config.manager.ts (setOverlayEnabled)

const OverlayEnabledSchema = z.boolean();
export type OverlayEnabled = z.infer<typeof OverlayEnabledSchema>;
export const overlayEnabledStore = localKv<OverlayEnabled>(
  'tier:overlay-enabled',
  OverlayEnabledSchema,
);

// ─── Shield overlay minimum severity ─────────────────────────────────────────
// Readers: config.manager.ts (getOverlayMinSeverity), shield-overlay.ts
// Writers: config.manager.ts (setOverlayMinSeverity)

const SeveritySchema = z.enum(['low', 'medium', 'high', 'critical']);
export type Severity = z.infer<typeof SeveritySchema>;
export const overlayMinSeverityStore = localKv<Severity>(
  'tier:overlay-min-severity',
  SeveritySchema,
);
