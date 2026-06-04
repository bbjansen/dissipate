'use client';

import { Square, icons, type LucideIcon as LucideIconType } from 'lucide-react';
import type { ComponentProps } from 'react';

interface Props extends Omit<ComponentProps<LucideIconType>, 'ref'> {
  name: string;
}

/**
 * Aliases for kebab names whose PascalCase form no longer exists in the
 * lucide-react@0.460 `icons` namespace. The namespace only re-exports the
 * current canonical (non-deprecated) icon names, so callers that still pass
 * legacy names would otherwise silently fall back to the Square placeholder.
 *
 * Each canonical target has been verified to exist in v0.460 via:
 *   node -e "const {icons}=require('lucide-react'); console.log(!!icons.X)"
 */
const KEBAB_ALIASES: Readonly<Record<string, string>> = Object.freeze({
  'bar-chart-3': 'ChartColumn',
  'bar-chart-2': 'ChartNoAxesColumn',
  'bar-chart': 'ChartBar',
  grid: 'Grid3x3',
  'alert-triangle': 'TriangleAlert',
  'alert-octagon': 'OctagonAlert',
  'pie-chart': 'ChartPie',
  'scatter-chart': 'ChartScatter',
  'check-square': 'SquareCheck',
  'play-circle': 'CirclePlay',
});

function toPascalCase(kebab: string): string {
  return kebab
    .split('-')
    .map((s) => s.charAt(0).toUpperCase() + s.slice(1))
    .join('');
}

function resolveIconKey(name: string): string {
  return KEBAB_ALIASES[name] ?? toPascalCase(name);
}

export function LucideIcon({ name, strokeWidth = 1.5, ...rest }: Props) {
  const key = resolveIconKey(name);
  // Guard against prototype-chain access (__proto__, toString, constructor,
  // hasOwnProperty, ...) — only resolve own properties of the icons map.
  const Component: LucideIconType = Object.hasOwn(icons, key)
    ? (icons[key as keyof typeof icons] as LucideIconType)
    : Square;
  return <Component strokeWidth={strokeWidth} {...rest} />;
}
