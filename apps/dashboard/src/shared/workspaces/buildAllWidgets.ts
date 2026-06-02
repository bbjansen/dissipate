import type { DockviewApi } from 'dockview-react'
import type { PanelDefinition } from '@/shared/components/PanelCatalogDrawer'

/**
 * Lay out every panel in the workspace as a non-tabbed grid.
 *
 * Large widgets stack vertically on the left. Medium widgets fill a
 * two-column block to the right of the large stack. Small widgets fill a
 * three-column block to the right of the medium block. Panels without a
 * size are skipped.
 */
export function buildAllWidgets(api: DockviewApi, panels: PanelDefinition[]): void {
  const large = panels.filter((p) => p.size === 'large')
  const medium = panels.filter((p) => p.size === 'medium')
  const small = panels.filter((p) => p.size === 'small')

  let lastLeft: { id: string } | null = null
  for (const p of large) {
    const opts: any = { id: p.id, component: p.id, title: p.title }
    if (lastLeft) opts.position = { referencePanel: lastLeft.id, direction: 'below' }
    lastLeft = api.addPanel(opts)
  }

  let firstMedium: { id: string } | null = null
  let mediumRowAnchor: { id: string } | null = null
  for (let i = 0; i < medium.length; i++) {
    const p = medium[i]
    const opts: any = { id: p.id, component: p.id, title: p.title }
    if (!firstMedium) {
      if (lastLeft) opts.position = { referencePanel: lastLeft.id, direction: 'right' }
      firstMedium = api.addPanel(opts)
      mediumRowAnchor = firstMedium
    } else if (i % 2 === 1) {
      opts.position = { referencePanel: mediumRowAnchor!.id, direction: 'right' }
      api.addPanel(opts)
    } else {
      const nextMed: { id: string } = api.addPanel({ ...opts, position: { referencePanel: mediumRowAnchor!.id, direction: 'below' } })
      mediumRowAnchor = nextMed
    }
  }

  const smallAnchor = firstMedium ?? lastLeft
  let firstSmall: { id: string } | null = null
  let smallRowAnchor: { id: string } | null = null
  for (let i = 0; i < small.length; i++) {
    const p = small[i]
    const opts: any = { id: p.id, component: p.id, title: p.title }
    if (!firstSmall) {
      if (smallAnchor) opts.position = { referencePanel: smallAnchor.id, direction: 'right' }
      firstSmall = api.addPanel(opts)
      smallRowAnchor = firstSmall
    } else if (i % 3 !== 0) {
      opts.position = { referencePanel: smallRowAnchor!.id, direction: 'right' }
      api.addPanel(opts)
    } else {
      const nextSmall: { id: string } = api.addPanel({ ...opts, position: { referencePanel: smallRowAnchor!.id, direction: 'below' } })
      smallRowAnchor = nextSmall
    }
  }
}
