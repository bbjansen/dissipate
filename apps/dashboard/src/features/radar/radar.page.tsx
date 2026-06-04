'use client';
/* eslint-disable @typescript-eslint/no-explicit-any -- TODO: sub-project D, ref docs/audits/2026-06-04-monorepo-refactor-gap-audit.md */

import { DockviewWorkspace, type WorkspaceConfig } from '@/shared/components/dockview-workspace';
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
