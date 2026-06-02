'use client';

import { DockviewWorkspace, type WorkspaceConfig } from '@/shared/components/DockviewWorkspace';
import { shieldPanelComponents } from './panels';
import { SHIELD_PANELS, SHIELD_PRESETS, buildShieldPreset } from './shield.workspace';
import { useShieldBroadcastListener } from './hooks/useShieldRpc';

const config: WorkspaceConfig = {
  pageId: 'shield',
  title: 'Shield',
  subtitle: 'Extension firewall',
  components: shieldPanelComponents as any,
  panels: SHIELD_PANELS,
  presets: SHIELD_PRESETS,
  buildPreset: buildShieldPreset,
  defaultPreset: 'control-panel',
};

export function ShieldPageInner() {
  // Listen for tier changes from extension — invalidates all shield queries instantly
  useShieldBroadcastListener();

  return <DockviewWorkspace config={config} />;
}
