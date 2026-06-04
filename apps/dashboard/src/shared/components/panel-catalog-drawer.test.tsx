import { describe, expect, it } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import {
  PanelCatalogDrawer,
  type LayoutPresetDefinition,
  type PanelDefinition,
} from './panel-catalog-drawer';

const panels: PanelDefinition[] = [
  { id: 'p1', title: 'Panel 1', description: '', category: 'C', icon: 'square', size: 'small' },
];

const presets: LayoutPresetDefinition[] = [
  {
    key: 'narr-1',
    name: 'First question?',
    description: 'd1',
    icon: 'help-circle',
    group: 'narrative',
  },
  {
    key: 'narr-2',
    name: 'Second question?',
    description: 'd2',
    icon: 'help-circle',
    group: 'narrative',
  },
  {
    key: 'all',
    name: 'All Widgets',
    description: 'every panel',
    icon: 'layout-grid',
    group: 'advanced',
  },
  {
    key: 'locked',
    name: 'Tier 2 only',
    description: 'gated',
    icon: 'lock',
    group: 'narrative',
    requiredTier: 2,
  },
];

const noop = () => {};

function renderDrawer(currentTier?: number) {
  return render(
    <PanelCatalogDrawer
      open
      onClose={noop}
      panels={panels}
      openPanelIds={new Set()}
      onTogglePanel={noop}
      presets={presets}
      onApplyPreset={noop}
      onResetLayout={noop}
      currentTier={currentTier}
    />
  );
}

describe('PanelCatalogDrawer', () => {
  it('renders presets under NARRATIVES and ADVANCED section headers', () => {
    renderDrawer();
    fireEvent.click(screen.getByRole('button', { name: /Presets/i }));
    expect(screen.getByText(/^Narratives$/i)).toBeTruthy();
    expect(screen.getByText(/^Advanced$/i)).toBeTruthy();
  });

  it('hides tier-locked presets when currentTier is below requiredTier', () => {
    renderDrawer(1);
    fireEvent.click(screen.getByRole('button', { name: /Presets/i }));
    expect(screen.queryByText('Tier 2 only')).toBeNull();
    expect(screen.getByText('First question?')).toBeTruthy();
  });

  it('shows tier-locked presets when currentTier meets requiredTier', () => {
    renderDrawer(2);
    fireEvent.click(screen.getByRole('button', { name: /Presets/i }));
    expect(screen.getByText('Tier 2 only')).toBeTruthy();
  });

  it('defaults missing currentTier to 1 (locks tier-2 presets)', () => {
    renderDrawer();
    fireEvent.click(screen.getByRole('button', { name: /Presets/i }));
    expect(screen.queryByText('Tier 2 only')).toBeNull();
  });
});
