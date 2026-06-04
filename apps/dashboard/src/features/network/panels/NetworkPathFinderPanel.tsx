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
