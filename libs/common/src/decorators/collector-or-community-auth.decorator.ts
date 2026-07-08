import { Roles } from './roles.decorator';

/**
 * Allows the extension's collector identity in addition to any logged-in
 * user. Use on personal endpoints whose data is (or is being) scoped by
 * collector, so an extension-only user (no X login) can reach them —
 * the extension-first model (ADR-010/018).
 */
export const CollectorOrCommunity = () =>
  Roles('collector', 'community', 'analyst', 'guardian', 'staff');
