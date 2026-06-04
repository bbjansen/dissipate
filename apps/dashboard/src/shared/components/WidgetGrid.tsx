'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { Responsive, WidthProvider, type Layout, type Layouts } from 'react-grid-layout';

const ResponsiveGridLayout = WidthProvider(Responsive);

const BREAKPOINTS = { lg: 1200, md: 996, sm: 768 };
const COLS = { lg: 12, md: 12, sm: 6 };
const DEBOUNCE_MS = 1000;

/** Module-level map so saveWidgetLayout can flush the latest state. */
const pendingLayouts = new Map<string, Layouts>();

function buildStorageKey(layoutId: string): string {
  return `dissipate:grid_layout:${layoutId}`;
}

function loadLayouts(layoutId: string, defaultLayout: Layout[]): Layouts {
  if (typeof window === 'undefined') {
    return { lg: defaultLayout, md: defaultLayout, sm: defaultLayout };
  }
  try {
    const raw = localStorage.getItem(buildStorageKey(layoutId));
    if (raw) {
      const parsed = JSON.parse(raw) as Layouts;
      if (parsed && typeof parsed === 'object') {
        return {
          lg: parsed.lg ?? defaultLayout,
          md: parsed.md ?? defaultLayout,
          sm: parsed.sm ?? defaultLayout,
        };
      }
    }
  } catch {
    // corrupted data -- fall through
  }
  return { lg: defaultLayout, md: defaultLayout, sm: defaultLayout };
}

interface WidgetGridProps {
  layoutId: string;
  defaultLayout: Layout[];
  onLayoutChange?: (layout: Layout[]) => void;
  isEditing?: boolean;
  children: React.ReactNode;
}

export function WidgetGrid({
  layoutId,
  defaultLayout,
  onLayoutChange,
  isEditing = false,
  children,
}: WidgetGridProps) {
  const [layouts, setLayouts] = useState<Layouts>(() => loadLayouts(layoutId, defaultLayout));
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Keep the module-level map in sync for saveWidgetLayout
  useEffect(() => {
    pendingLayouts.set(layoutId, layouts);
    return () => {
      pendingLayouts.delete(layoutId);
    };
  }, [layoutId, layouts]);

  // Sync default layout changes (e.g. on reset)
  const defaultKey = defaultLayout.map((l) => l.i).join(',');
  const prevDefaultKey = useRef(defaultKey);
  useEffect(() => {
    if (prevDefaultKey.current !== defaultKey) {
      prevDefaultKey.current = defaultKey;
      setLayouts({ lg: defaultLayout, md: defaultLayout, sm: defaultLayout });
    }
  }, [defaultKey, defaultLayout]);

  const handleLayoutChange = useCallback(
    (_currentLayout: Layout[], allLayouts: Layouts) => {
      setLayouts(allLayouts);
      onLayoutChange?.(_currentLayout);

      if (debounceRef.current) clearTimeout(debounceRef.current);
      debounceRef.current = setTimeout(() => {
        try {
          localStorage.setItem(buildStorageKey(layoutId), JSON.stringify(allLayouts));
        } catch {
          // storage full -- ignore
        }
      }, DEBOUNCE_MS);
    },
    [layoutId, onLayoutChange]
  );

  useEffect(() => {
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, []);

  const rowHeight = 40;

  return (
    <ResponsiveGridLayout
      className="widget-grid-layout"
      layouts={layouts}
      breakpoints={BREAKPOINTS}
      cols={COLS}
      rowHeight={rowHeight}
      isDraggable={isEditing}
      isResizable={isEditing}
      draggableHandle=".drag-handle"
      containerPadding={[0, 0]}
      margin={[16, 16]}
      onLayoutChange={handleLayoutChange}
      useCSSTransforms
    >
      {children}
    </ResponsiveGridLayout>
  );
}

/** Immediately persist the current layout, bypassing debounce. */
export function saveWidgetLayout(layoutId: string): void {
  const current = pendingLayouts.get(layoutId);
  if (!current) return;
  try {
    localStorage.setItem(buildStorageKey(layoutId), JSON.stringify(current));
  } catch {
    // storage full -- ignore
  }
}

export function resetWidgetLayout(layoutId: string): void {
  try {
    localStorage.removeItem(buildStorageKey(layoutId));
  } catch {
    // ignore
  }
}
