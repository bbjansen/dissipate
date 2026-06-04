'use client';

import { forwardRef } from 'react';
import { GraphRenderer } from './graph/graph-renderer';
import type { GlobalNetworkGraphHandle, GraphProps } from './graph/types';

// Re-export types for consumers
export type { GlobalNetworkGraphHandle } from './graph/types';

/**
 * Main network graph component — thin wrapper that delegates to GraphRenderer.
 * All rendering, interaction, and data logic lives in the graph/ sub-directory.
 */
export const GlobalNetworkGraph = forwardRef<GlobalNetworkGraphHandle, GraphProps>(
  function GlobalNetworkGraphInner(props, ref) {
    return <GraphRenderer ref={ref} {...props} />;
  }
);

GlobalNetworkGraph.displayName = 'GlobalNetworkGraph';
