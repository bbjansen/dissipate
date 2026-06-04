/**
 * DOM attribute / class identifiers shared by the overlay renderer surfaces.
 * Centralising them lets each renderer module reference the same selectors
 * without circular imports.
 */

export const SHIELD_ATTR = 'data-dissipate-shield';
export const SHIELD_TOOLTIP_CLASS = '__dissipate_shield_tooltip';
export const SHIELD_BANNER_ID = '__dissipate_shield_banner';
export const SHIELD_BADGE_CLASS = '__dissipate_shield_badge';
