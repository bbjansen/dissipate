'use client';

import { DockviewWorkspace, type WorkspaceConfig } from '@/shared/components/DockviewWorkspace';
import { radarPanelComponents } from './panels';
import { RADAR_PANELS, RADAR_PRESETS, buildRadarPreset } from './radar.workspace';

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
