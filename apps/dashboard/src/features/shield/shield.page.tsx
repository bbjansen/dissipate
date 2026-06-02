'use client';

import { DockviewWorkspace, type WorkspaceConfig } from '@/shared/components/DockviewWorkspace';
import { shieldPanelComponents } from './panels';
import {
  SHIELD_PANELS,
  SHIELD_PRESETS,
  SHIELD_DEFAULT_PRESET,
  buildShieldPreset,
} from './shield.workspace';
import { useShieldBroadcastListener, useShieldRpc } from './hooks/useShieldRpc';

const config: WorkspaceConfig = {
  pageId: 'shield',
  title: 'Shield',
  subtitle: 'Extension firewall',
  components: shieldPanelComponents as any,
  panels: SHIELD_PANELS,
  presets: SHIELD_PRESETS,
  buildPreset: buildShieldPreset,
  defaultPreset: SHIELD_DEFAULT_PRESET,
};

export function ShieldPageInner() {
  // Listen for tier changes from extension — invalidates all shield queries instantly
  useShieldBroadcastListener();

  // Resolve the user's extension tier so the catalog drawer can hide
  // tier-locked narratives (e.g. "Configure and control" needs tier 2+).
  const { data: settings } = useShieldRpc<{ tier: number }>('getSettings');
  const currentTier = settings?.tier ?? 1;

  return <DockviewWorkspace config={config} currentTier={currentTier} />;
}
