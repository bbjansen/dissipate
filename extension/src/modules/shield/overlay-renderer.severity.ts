/**
 * Severity → numeric weight / colour mappings used by the overlay renderer.
 *
 * Kept in a leaf module so both the avatar-ring helper and the profile banner
 * can depend on the same lookup tables without circular imports.
 */

import type { ShieldSeverity } from './types';

const SEVERITY_ORDER: Record<ShieldSeverity, number> = {
  low: 0,
  medium: 1,
  high: 2,
  critical: 3,
};

export function severityOrder(severity: ShieldSeverity): number {
  return SEVERITY_ORDER[severity];
}

export function severityColor(severity: ShieldSeverity): string {
  switch (severity) {
    case 'critical':
    case 'high':
      return '#dc2626'; // red-600
    case 'medium':
      return '#d97706'; // amber-600
    case 'low':
      return '#6b7280'; // gray-500
  }
}

export function isAlwaysVisible(severity: ShieldSeverity): boolean {
  return severity === 'critical' || severity === 'high';
}
