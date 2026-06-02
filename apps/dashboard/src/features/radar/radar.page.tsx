'use client';

import { DockviewWorkspace, type WorkspaceConfig } from '@/shared/components/DockviewWorkspace';
import { radarPanelComponents } from './panels';
import {
  RADAR_PANELS,
  RADAR_PRESETS,
  RADAR_DEFAULT_PRESET,
  buildRadarPreset,
} from './radar.workspace';

const config: WorkspaceConfig = {
  pageId: 'radar',
  title: 'Radar',
  subtitle: 'Situational awareness',
  components: radarPanelComponents as any,
  panels: RADAR_PANELS,
  presets: RADAR_PRESETS,
  buildPreset: buildRadarPreset,
  defaultPreset: RADAR_DEFAULT_PRESET,
};

export function RadarPageInner() {
  return <DockviewWorkspace config={config} />;
}
