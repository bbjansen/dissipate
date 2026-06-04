'use client';

import { DockviewWorkspace, type WorkspaceConfig } from '@/shared/components/DockviewWorkspace';
import { entityPanelComponents } from './panels';
import {
  ENTITIES_PANELS,
  ENTITIES_PRESETS,
  ENTITIES_DEFAULT_PRESET,
  buildEntitiesPreset,
  guestPanels,
} from './entities.workspace';

const config: WorkspaceConfig = {
  pageId: 'entities',
  title: 'Entity Explorer',
  subtitle: 'Narratives, hashtags, URLs and other entities across platforms',
  components: entityPanelComponents as any,
  panels: ENTITIES_PANELS,
  presets: ENTITIES_PRESETS,
  buildPreset: buildEntitiesPreset,
  defaultPreset: ENTITIES_DEFAULT_PRESET,
};

export function EntitiesPageInner() {
  return <DockviewWorkspace config={config} guestPanels={guestPanels} />;
}
