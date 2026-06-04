import type MultiGraph from 'graphology';
import type Sigma from 'sigma';
import type { GraphRefs } from './types';

interface BoxSelectContext {
  graph: MultiGraph;
  renderer: Sigma;
  refs: GraphRefs;
  setBoxRect: React.Dispatch<
    React.SetStateAction<{ x: number; y: number; w: number; h: number } | null>
  >;
  onBoxSelect?: (nodeIds: string[]) => void;
}

export interface BoxSelectHandlers {
  attach: () => void;
  detach: () => void;
}

export function createBoxSelectHandlers(ctx: BoxSelectContext): BoxSelectHandlers {
  const { graph, renderer, refs, setBoxRect, onBoxSelect } = ctx;
  const container = renderer.getContainer();

  const handleBoxMouseDown = (e: MouseEvent) => {
    if (!e.shiftKey || e.button !== 0) return;
    let clickedNode = false;
    const clickX = e.offsetX;
    const clickY = e.offsetY;
    graph.forEachNode((node) => {
      if (clickedNode) return;
      const display = renderer.getNodeDisplayData(node);
      if (!display || display.hidden) return;
      const vp = renderer.graphToViewport({ x: display.x, y: display.y });
      const dist = Math.sqrt((vp.x - clickX) ** 2 + (vp.y - clickY) ** 2);
      if (dist <= display.size + 4) clickedNode = true;
    });
    if (clickedNode) return;
    refs.boxSelectRef.current = { startX: e.offsetX, startY: e.offsetY, active: true };
    e.preventDefault();
  };

  const handleBoxMouseMove = (e: MouseEvent) => {
    const bs = refs.boxSelectRef.current;
    if (!bs?.active) return;
    const x = Math.min(bs.startX, e.offsetX);
    const y = Math.min(bs.startY, e.offsetY);
    const w = Math.abs(e.offsetX - bs.startX);
    const h = Math.abs(e.offsetY - bs.startY);
    setBoxRect({ x, y, w, h });
  };

  const handleBoxMouseUp = (e: MouseEvent) => {
    const bs = refs.boxSelectRef.current;
    if (!bs?.active) return;
    refs.boxSelectRef.current = null;

    const x1 = Math.min(bs.startX, e.offsetX);
    const y1 = Math.min(bs.startY, e.offsetY);
    const x2 = Math.max(bs.startX, e.offsetX);
    const y2 = Math.max(bs.startY, e.offsetY);

    if (x2 - x1 > 5 && y2 - y1 > 5 && onBoxSelect) {
      const selectedIds: string[] = [];
      graph.forEachNode((node) => {
        const display = renderer.getNodeDisplayData(node);
        if (!display || display.hidden) return;
        const vp = renderer.graphToViewport({ x: display.x, y: display.y });
        if (vp.x >= x1 && vp.x <= x2 && vp.y >= y1 && vp.y <= y2) {
          selectedIds.push(node);
        }
      });
      if (selectedIds.length > 0) {
        onBoxSelect(selectedIds);
      }
    }
    setBoxRect(null);
  };

  return {
    attach: () => {
      container.addEventListener('mousedown', handleBoxMouseDown);
      container.addEventListener('mousemove', handleBoxMouseMove);
      container.addEventListener('mouseup', handleBoxMouseUp);
    },
    detach: () => {
      container.removeEventListener('mousedown', handleBoxMouseDown);
      container.removeEventListener('mousemove', handleBoxMouseMove);
      container.removeEventListener('mouseup', handleBoxMouseUp);
    },
  };
}
