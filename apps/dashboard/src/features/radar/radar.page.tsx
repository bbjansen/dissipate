'use client';

import dynamic from 'next/dynamic';
import type { WorkspaceConfig } from '@/shared/components/DockviewWorkspace';
import { WorkspaceLoadingFallback } from '@/shared/components/WorkspaceLoadingFallback';
import { radarPanelComponents } from './panels';
import { RADAR_PANELS, RADAR_PRESETS, buildRadarPreset } from './radar.workspace';

const DockviewWorkspace = dynamic(
  () => import('@/shared/components/DockviewWorkspace').then(m => m.DockviewWorkspace),
  { ssr: false, loading: () => <WorkspaceLoadingFallback /> },
);

const config: WorkspaceConfig = {
  pageId: 'radar',
  title: 'Radar',
  subtitle: 'Situational awareness',
  components: radarPanelComponents as any,
  panels: RADAR_PANELS,
  presets: RADAR_PRESETS,
  buildPreset: buildRadarPreset,
  defaultPreset: 'overview',
};

export function RadarPageInner() {
  return <DockviewWorkspace config={config} />;
}
