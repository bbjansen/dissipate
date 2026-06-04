/**
 * Top-of-popup + footer tier badge — single writer for both surfaces so view
 * switches keep them in sync.
 */

import { TIER_PILL_LABELS } from './popup.constants';
import { $ } from './popup.utils';

export function updateTierPill(tier: number): void {
  const pill = $('tier-pill');
  pill.textContent = TIER_PILL_LABELS[tier] ?? `Tier ${tier}`;
  pill.dataset['tier'] = String(tier);
  $('footer-tier').textContent = TIER_PILL_LABELS[tier] ?? `Tier ${tier}`;
}
