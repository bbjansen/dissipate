import type Sigma from 'sigma';
import type MultiGraph from 'graphology';
import type { GraphRefs } from './types';
import type { ContextMenuState } from '../node-context-menu';

interface ClickHandlersContext {
  graph: MultiGraph;
  renderer: Sigma;
  refs: GraphRefs;
  onNodeClick: (nodeId: string) => void;
  onNodeSelect?: (nodeId: string) => void;
  onToggleNodeSelection?: (nodeId: string) => void;
  setContextMenu: React.Dispatch<React.SetStateAction<ContextMenuState>>;
}

export interface ClickHandlers {
  attach: () => void;
  detach: () => void;
}

export function createClickHandlers(ctx: ClickHandlersContext): ClickHandlers {
  const {
    graph,
    renderer,
    refs,
    onNodeClick,
    onNodeSelect,
    onToggleNodeSelection,
    setContextMenu,
  } = ctx;
  const container = renderer.getContainer();

  renderer.on('clickNode', ({ node, event }) => {
    if (refs.dragStateRef.current?.isDragging) return;
    const mouseEvent = event.original as MouseEvent;
    if (mouseEvent.shiftKey && onToggleNodeSelection) {
      onToggleNodeSelection(node);
      return;
    }
    if (onNodeSelect) {
      onNodeSelect(node);
    } else {
      onNodeClick(node);
    }
  });

  renderer.on('rightClickNode', ({ node, event }) => {
    const mouseEvent = event.original as MouseEvent;
    mouseEvent.preventDefault();
    const containerRect = container.getBoundingClientRect();
    const nodeAttrs = graph.getNodeAttributes(node);
    setContextMenu({
      visible: true,
      x: mouseEvent.clientX - containerRect.left,
      y: mouseEvent.clientY - containerRect.top,
      nodeId: node,
      nodeLabel: (nodeAttrs.label as string) ?? node,
    });
  });

  const handleContextMenu = (e: MouseEvent) => {
    e.preventDefault();
  };

  return {
    attach: () => {
      container.addEventListener('contextmenu', handleContextMenu);
    },
    detach: () => {
      container.removeEventListener('contextmenu', handleContextMenu);
    },
  };
}
