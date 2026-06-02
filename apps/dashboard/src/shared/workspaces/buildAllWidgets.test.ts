import { describe, expect, it, vi } from 'vitest'
import { buildAllWidgets } from './buildAllWidgets'
import type { PanelDefinition } from '@/shared/components/PanelCatalogDrawer'

function stubApi() {
  const calls: any[] = []
  return {
    addPanel: vi.fn((opts: any) => {
      calls.push(opts)
      return { id: opts.id }
    }),
    calls,
  }
}

const panels: PanelDefinition[] = [
  { id: 'big-graph', title: 'Graph', description: '', category: '', icon: 'square', size: 'large' },
  { id: 'big-feed',  title: 'Feed',  description: '', category: '', icon: 'square', size: 'large' },
  { id: 'med-heat',  title: 'Heat',  description: '', category: '', icon: 'square', size: 'medium' },
  { id: 'med-chart', title: 'Chart', description: '', category: '', icon: 'square', size: 'medium' },
  { id: 'small-1',   title: 'S1',    description: '', category: '', icon: 'square', size: 'small' },
  { id: 'small-2',   title: 'S2',    description: '', category: '', icon: 'square', size: 'small' },
  { id: 'small-3',   title: 'S3',    description: '', category: '', icon: 'square', size: 'small' },
  { id: 'small-4',   title: 'S4',    description: '', category: '', icon: 'square', size: 'small' },
]

describe('buildAllWidgets', () => {
  it('adds every panel exactly once', () => {
    const api = stubApi()
    buildAllWidgets(api as any, panels)
    const ids = api.calls.map((c) => c.id).sort()
    expect(ids).toEqual([
      'big-feed', 'big-graph', 'med-chart', 'med-heat',
      'small-1', 'small-2', 'small-3', 'small-4',
    ])
  })

  it('places the first large widget as a root (no referencePanel)', () => {
    const api = stubApi()
    buildAllWidgets(api as any, panels)
    const firstLarge = api.calls.find((c) => c.id === 'big-graph')
    expect(firstLarge.position).toBeUndefined()
  })

  it('places mediums to the right of the large stack', () => {
    const api = stubApi()
    buildAllWidgets(api as any, panels)
    const firstMedium = api.calls.find((c) => c.id === 'med-heat')
    expect(firstMedium.position?.direction).toBe('right')
  })

  it('omits any panel without a size', () => {
    const api = stubApi()
    const withMissing = [
      ...panels,
      { id: 'no-size', title: 'X', description: '', category: '', icon: 'square' } as any,
    ]
    buildAllWidgets(api as any, withMissing)
    const ids = api.calls.map((c) => c.id)
    expect(ids).not.toContain('no-size')
  })

  it('works when only small widgets are present', () => {
    const api = stubApi()
    buildAllWidgets(api as any, panels.filter((p) => p.size === 'small'))
    const ids = api.calls.map((c) => c.id).sort()
    expect(ids).toEqual(['small-1', 'small-2', 'small-3', 'small-4'])
  })

  it('works when only one panel is present', () => {
    const api = stubApi()
    buildAllWidgets(api as any, [panels[0]])
    expect(api.calls).toHaveLength(1)
    expect(api.calls[0].id).toBe('big-graph')
    expect(api.calls[0].position).toBeUndefined()
  })
})
