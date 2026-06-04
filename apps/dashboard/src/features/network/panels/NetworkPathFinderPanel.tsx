/* eslint-disable react-hooks/refs -- TODO: sub-project D, ref docs/audits/2026-06-04-monorepo-refactor-gap-audit.md */
'use client';

import { PanelShellBasic } from '@/shared/components/PanelShell';
import { useNetworkContext } from '../NetworkContext';
import { PathFinderPanel } from '../PathFinderPanel';

export function NetworkPathFinderPanel() {
  const { graphHandleRef, handleHighlightPath } = useNetworkContext();
  const graph = graphHandleRef.current?.getGraph() ?? null;

  return (
    <PanelShellBasic>
      <PathFinderPanel graph={graph} onHighlightPath={handleHighlightPath} />
    </PanelShellBasic>
  );
}
