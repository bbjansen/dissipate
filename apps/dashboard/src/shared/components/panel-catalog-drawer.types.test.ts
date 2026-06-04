import { describe, expect, it } from 'vitest';
import type { PanelDefinition, LayoutPresetDefinition } from './panel-catalog-drawer';

describe('PanelCatalogDrawer types', () => {
  it('PanelDefinition requires size field', () => {
    const panel: PanelDefinition = {
      id: 'x',
      title: 'X',
      description: 'X',
      category: 'X',
      icon: 'square',
      size: 'small',
    };
    expect(panel.size).toBe('small');
  });

  it('LayoutPresetDefinition accepts optional group and requiredTier', () => {
    const preset: LayoutPresetDefinition = {
      key: 'k',
      name: 'N',
      description: 'D',
      icon: 'square',
      group: 'narrative',
      requiredTier: 2,
    };
    expect(preset.group).toBe('narrative');
    expect(preset.requiredTier).toBe(2);
  });

  it('LayoutPresetDefinition is backwards compatible without group/requiredTier', () => {
    const preset: LayoutPresetDefinition = {
      key: 'k',
      name: 'N',
      description: 'D',
      icon: 'square',
    };
    expect(preset.key).toBe('k');
  });
});
