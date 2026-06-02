import { describe, expect, it, vi } from 'vitest'
import {
  ENTITY_DETAIL_PANELS,
  ENTITY_DETAIL_PRESETS,
  ENTITY_DETAIL_DEFAULT_PRESET,
  buildEntityDetailPreset,
} from './entity-detail.workspace'

function stubApi() {
  const ids: string[] = []
  return {
    addPanel: vi.fn((opts: any) => { ids.push(opts.id); return { id: opts.id } }),
    ids,
  }
}

describe('entity-detail.workspace', () => {
  it('every panel declares a size', () => {
    for (const p of ENTITY_DETAIL_PANELS) {
      expect(['small', 'medium', 'large']).toContain(p.size)
    }
  })

  it('exposes the documented narrative + advanced preset keys', () => {
    expect(ENTITY_DETAIL_PRESETS.map((p) => p.key).sort()).toEqual(
      ['all-widgets', 'how-is-it-framed', 'what-connected-to', 'who-talks-about-this'],
    )
  })

  it('default preset is what-connected-to', () => {
    expect(ENTITY_DETAIL_DEFAULT_PRESET).toBe('what-connected-to')
  })

  it('all-widgets preset is in the advanced group', () => {
    const adv = ENTITY_DETAIL_PRESETS.find((p) => p.key === 'all-widgets')
    expect(adv?.group).toBe('advanced')
  })

  it('narrative presets are tagged as group=narrative', () => {
    const narrativeKeys = ['what-connected-to', 'who-talks-about-this', 'how-is-it-framed']
    for (const key of narrativeKeys) {
      const preset = ENTITY_DETAIL_PRESETS.find((p) => p.key === key)
      expect(preset?.group).toBe('narrative')
    }
  })

  it('what-connected-to adds graph + cooccurrences + type-distribution', () => {
    const api = stubApi()
    buildEntityDetailPreset(api as any, 'what-connected-to')
    expect(api.ids.sort()).toEqual(['entity-cooccurrences', 'entity-graph', 'entity-type-distribution'])
  })

  it('who-talks-about-this adds accounts + platforms + mentions', () => {
    const api = stubApi()
    buildEntityDetailPreset(api as any, 'who-talks-about-this')
    expect(api.ids.sort()).toEqual(['entity-accounts', 'entity-mentions', 'entity-platforms'])
  })

  it('how-is-it-framed adds sentiment + tags + cooccurrences', () => {
    const api = stubApi()
    buildEntityDetailPreset(api as any, 'how-is-it-framed')
    expect(api.ids.sort()).toEqual(['entity-cooccurrences', 'entity-sentiment', 'entity-tags'])
  })

  it('all-widgets adds every registered panel', () => {
    const api = stubApi()
    buildEntityDetailPreset(api as any, 'all-widgets')
    expect(api.ids.sort()).toEqual(ENTITY_DETAIL_PANELS.map((p) => p.id).sort())
  })
})
