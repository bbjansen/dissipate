/* eslint-disable @typescript-eslint/no-unused-vars, react-hooks/exhaustive-deps -- TODO: sub-project D, ref docs/audits/2026-06-04-monorepo-refactor-gap-audit.md */
import { useEffect, useCallback } from 'react';
import type Sigma from 'sigma';
import type MultiGraph from 'graphology';
import type { EdgeType } from '../network.constants';
import type { GraphRefs } from './types';

/**
 * Keeps mutable refs in sync with prop values so that Sigma reducers
 * (which capture refs, not props) always see the latest state.
 */
export function useGraphInteraction(
  {
    sigmaRef,
    highlightedNodesRef,
    hiddenEdgeTypesRef,
    pathNodesRef,
    pathEdgesRef,
    animateFlowsRef,
    replayCutoffRef,
    hiddenNodesRef,
    selectedNodesRef,
  }: Pick<
    GraphRefs,
    | 'sigmaRef'
    | 'highlightedNodesRef'
    | 'hiddenEdgeTypesRef'
    | 'pathNodesRef'
    | 'pathEdgesRef'
    | 'animateFlowsRef'
    | 'replayCutoffRef'
    | 'hiddenNodesRef'
    | 'selectedNodesRef'
  >,
  props: {
    highlightedNodes?: Set<string> | null;
    hiddenEdgeTypes?: Set<EdgeType>;
    pathNodes?: Set<string> | null;
    pathEdges?: Set<string> | null;
    animateFlows?: boolean;
    replayCutoff?: Date | null;
    hiddenNodes?: Set<string> | null;
    selectedNodes?: Set<string> | null;
  }
) {
  useEffect(() => {
    highlightedNodesRef.current = props.highlightedNodes ?? null;
    sigmaRef.current?.refresh();
  }, [props.highlightedNodes]);

  useEffect(() => {
    hiddenEdgeTypesRef.current = props.hiddenEdgeTypes ?? new Set();
    sigmaRef.current?.refresh();
  }, [props.hiddenEdgeTypes]);

  useEffect(() => {
    pathNodesRef.current = props.pathNodes ?? null;
    pathEdgesRef.current = props.pathEdges ?? null;
    sigmaRef.current?.refresh();
  }, [props.pathNodes, props.pathEdges]);

  useEffect(() => {
    animateFlowsRef.current = props.animateFlows ?? false;
  }, [props.animateFlows]);

  useEffect(() => {
    replayCutoffRef.current = props.replayCutoff ? props.replayCutoff.getTime() : null;
    sigmaRef.current?.refresh();
  }, [props.replayCutoff]);

  useEffect(() => {
    hiddenNodesRef.current = props.hiddenNodes ?? null;
    sigmaRef.current?.refresh();
  }, [props.hiddenNodes]);

  useEffect(() => {
    selectedNodesRef.current = props.selectedNodes ?? null;
    sigmaRef.current?.refresh();
  }, [props.selectedNodes]);
}
