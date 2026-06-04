import type MultiGraph from 'graphology';
import type Sigma from 'sigma';
import type { GraphRefs } from './types';

interface DragHandlersContext {
  graph: MultiGraph;
  renderer: Sigma;
  refs: GraphRefs;
}

export interface DragHandlers {
  attach: () => void;
  detach: () => void;
}

export function createDragHandlers(ctx: DragHandlersContext): DragHandlers {
  const { graph, renderer, refs } = ctx;
  const container = renderer.getContainer();

  const onDownNode = ({
    node,
    event,
  }: {
    node: string;
    event: { preventSigmaDefault: () => void };
  }) => {
    refs.dragStateRef.current = { node, isDragging: true };
    graph.setNodeAttribute(node, 'highlighted', true);
    renderer.getCamera().disable();
    container.style.cursor = 'grabbing';
    event.preventSigmaDefault();
  };

  const onEnterNodeCursor = () => {
    if (!refs.dragStateRef.current?.isDragging) {
      container.style.cursor = 'grab';
    }
  };

  const onLeaveNodeCursor = () => {
    if (!refs.dragStateRef.current?.isDragging) {
      container.style.cursor = 'default';
    }
  };

  const handleMouseMove = (e: MouseEvent) => {
    const drag = refs.dragStateRef.current;
    if (!drag?.isDragging) return;
    const pos = renderer.viewportToGraph({ x: e.offsetX, y: e.offsetY });
    graph.setNodeAttribute(drag.node, 'x', pos.x);
    graph.setNodeAttribute(drag.node, 'y', pos.y);
  };

  const handleMouseUp = () => {
    const drag = refs.dragStateRef.current;
    if (!drag) return;
    graph.removeNodeAttribute(drag.node, 'highlighted');
    refs.dragStateRef.current = null;
    renderer.getCamera().enable();
    container.style.cursor = 'default';
  };

  return {
    attach: () => {
      renderer.on('downNode', onDownNode);
      renderer.on('enterNode', onEnterNodeCursor);
      renderer.on('leaveNode', onLeaveNodeCursor);
      container.addEventListener('mousemove', handleMouseMove);
      container.addEventListener('mouseup', handleMouseUp);
      container.addEventListener('mouseleave', handleMouseUp);
    },
    detach: () => {
      container.removeEventListener('mousemove', handleMouseMove);
      container.removeEventListener('mouseup', handleMouseUp);
      container.removeEventListener('mouseleave', handleMouseUp);
    },
  };
}
