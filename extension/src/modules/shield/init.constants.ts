/// <reference types="chrome"/>
import type { ShieldSeverity } from '../../shared/types/shield.types';

export const LOG_PREFIX = '[Shield Overlay]';
export const SHIELD_ATTR = 'data-dissipate-shield';
export const SHIELD_TOOLTIP_CLASS = '__dissipate_shield_tooltip';
export const SHIELD_BANNER_ID = '__dissipate_shield_banner';
export const SHIELD_BADGE_CLASS = '__dissipate_shield_badge';

export const SEVERITY_ORDER: Record<ShieldSeverity, number> = {
  low: 0,
  medium: 1,
  high: 2,
  critical: 3,
};

export const LOCAL_CHECK_CACHE_TTL_MS = 60_000;

export const NON_USER_PATH_SEGMENTS = [
  'home',
  'explore',
  'search',
  'notifications',
  'messages',
  'settings',
  'i',
];
