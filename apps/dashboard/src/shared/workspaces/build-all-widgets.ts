/* eslint-disable @typescript-eslint/no-explicit-any -- TODO: sub-project D, ref docs/audits/2026-06-04-monorepo-refactor-gap-audit.md */
import type { DockviewApi } from 'dockview-react';
import type { PanelDefinition } from '@/shared/components/panel-catalog-drawer';

/**
 * Lay out every panel in the workspace as a non-tabbed grid.
 *
 * Large widgets stack vertically on the left. Medium widgets fill a
 * two-column block to the right of the large stack. Small widgets fill a
 * three-column block to the right of the medium block. Panels without a
 * size are skipped.
 *
 * Row anchoring: within each size block we track two anchors per row.
 *   - `prev`     — the most recently placed cell in the current row. Each
 *                  new `direction:'right'` placement anchors to this so
 *                  cells stack left-to-right in sequence.
 *   - `rowStart` — the first cell of the current row. A row break is a
 *                  `direction:'below'` of `rowStart`, which lands the new
 *                  row at the bottom of the row's leftmost column. The
 *                  freshly added cell then becomes the next `rowStart`.
 *
 * The previous implementation reused the row's first cell as the anchor
 * for every subsequent `'right'` placement AND for the next-row `'below'`,
 * which scrambled the grid for >= 6 smalls or >= 4 mediums because
 * Dockview's `'below'` only splits the reference leaf's column, not the
 * whole row.
 */
export function buildAllWidgets(api: DockviewApi, panels: PanelDefinition[]): void {
  const large = panels.filter((p) => p.size === 'large');
  const medium = panels.filter((p) => p.size === 'medium');
  const small = panels.filter((p) => p.size === 'small');

  const toOpts = (p: PanelDefinition) => ({ id: p.id, component: p.id, title: p.title });

  // Large widgets stack vertically on the left (1 per row).
  let largeAnchor: { id: string } | null = null;
  for (const p of large) {
    const opts: any = toOpts(p);
    if (largeAnchor) opts.position = { referencePanel: largeAnchor.id, direction: 'below' };
    largeAnchor = api.addPanel(opts);
  }

  // Medium widgets fill a 2-column block to the right of the large stack.
  const mediumStartAnchor = largeAnchor ? { id: largeAnchor.id } : null;
  let firstMediumOfBlock: { id: string } | null = null;
  let prev: { id: string } | null = null;
  let rowStart: { id: string } | null = null;
  for (let i = 0; i < medium.length; i++) {
    const opts: any = toOpts(medium[i]);
    if (i === 0) {
      if (mediumStartAnchor)
        opts.position = { referencePanel: mediumStartAnchor.id, direction: 'right' };
      const added = api.addPanel(opts);
      firstMediumOfBlock = added;
      prev = added;
      rowStart = added;
    } else if (i % 2 === 0) {
      opts.position = { referencePanel: rowStart!.id, direction: 'below' };
      const added = api.addPanel(opts);
      prev = added;
      rowStart = added;
    } else {
      opts.position = { referencePanel: prev!.id, direction: 'right' };
      const added = api.addPanel(opts);
      prev = added;
    }
  }

  // Small widgets fill a 3-column block to the right of mediums (or large).
  const smallStartAnchor = firstMediumOfBlock ?? largeAnchor;
  prev = null;
  rowStart = null;
  for (let i = 0; i < small.length; i++) {
    const opts: any = toOpts(small[i]);
    if (i === 0) {
      if (smallStartAnchor)
        opts.position = { referencePanel: smallStartAnchor.id, direction: 'right' };
      const added = api.addPanel(opts);
      prev = added;
      rowStart = added;
    } else if (i % 3 === 0) {
      opts.position = { referencePanel: rowStart!.id, direction: 'below' };
      const added = api.addPanel(opts);
      prev = added;
      rowStart = added;
    } else {
      opts.position = { referencePanel: prev!.id, direction: 'right' };
      const added = api.addPanel(opts);
      prev = added;
    }
  }
}
