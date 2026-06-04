/* eslint-disable react-hooks/refs -- TODO: sub-project D, ref docs/audits/2026-06-04-monorepo-refactor-gap-audit.md */
'use client';

import { PanelShellBasic } from '@/shared/components/panel-shell';
import { useNetworkContext } from '../network-context';
import { PathFinderPanel } from '../path-finder-panel';

export function NetworkPathFinderPanel() {
  const { graphHandleRef, handleHighlightPath } = useNetworkContext();
  const graph = graphHandleRef.current?.getGraph() ?? null;

  return (
    <PanelShellBasic>
      <PathFinderPanel graph={graph} onHighlightPath={handleHighlightPath} />
    </PanelShellBasic>
  );
}
