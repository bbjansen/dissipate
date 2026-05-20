'use client';

import dynamic from 'next/dynamic';
import type { WorkspaceConfig } from '@/shared/components/DockviewWorkspace';
import { WorkspaceLoadingFallback } from '@/shared/components/WorkspaceLoadingFallback';
import { shieldPanelComponents } from './panels';
import { SHIELD_PANELS, SHIELD_PRESETS, buildShieldPreset } from './shield.workspace';

const DockviewWorkspace = dynamic(
  () => import('@/shared/components/DockviewWorkspace').then(m => m.DockviewWorkspace),
  { ssr: false, loading: () => <WorkspaceLoadingFallback /> },
);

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
  // No guestPanels — Shield uses TierGate on individual panels instead of AuthGate
  return <DockviewWorkspace config={config} />;
}
