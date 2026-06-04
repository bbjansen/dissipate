'use client';
/* eslint-disable @typescript-eslint/no-explicit-any -- TODO: sub-project D, ref docs/audits/2026-06-04-monorepo-refactor-gap-audit.md */

import { useCallback } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useSocketEvent, useSocketRoom } from '@/shared/hooks/use-socket.hook';
import { DockviewWorkspace, type WorkspaceConfig } from '@/shared/components/dockview-workspace';
import { homePanelComponents } from './panels';
import {
  HOME_PANELS,
  HOME_PRESETS,
  HOME_DEFAULT_PRESET,
  buildHomePreset,
  guestPanels,
} from './home.workspace';

const config: WorkspaceConfig = {
  pageId: 'home',
  title: 'Threat Operations Center',
  subtitle: 'Real-time overview',
  components: homePanelComponents as any,
  panels: HOME_PANELS,
  presets: HOME_PRESETS,
  buildPreset: buildHomePreset,
  defaultPreset: HOME_DEFAULT_PRESET,
};

export function HomePageInner() {
  const qc = useQueryClient();

  useSocketRoom('dashboard:overview');

  const handleNewAlert = useCallback(() => {
    qc.invalidateQueries({ queryKey: ['alerts', 'recent'] });
    qc.invalidateQueries({ queryKey: ['stats', 'overview'] });
  }, [qc]);

  const handleScoreUpdate = useCallback(() => {
    qc.invalidateQueries({ queryKey: ['accounts', 'top-suspicious'] });
    qc.invalidateQueries({ queryKey: ['stats', 'score-distribution'] });
  }, [qc]);

  useSocketEvent('new_alert', handleNewAlert);
  useSocketEvent('score_update', handleScoreUpdate);

  return <DockviewWorkspace config={config} guestPanels={guestPanels} />;
}
