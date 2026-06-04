/* eslint-disable max-lines -- TODO: sub-project D, ref docs/audits/2026-06-04-monorepo-refactor-gap-audit.md */
'use client';

import { useEffect, useRef, useCallback } from 'react';

export interface ContextMenuAction {
  /** Navigate to the account detail page */
  viewAccount: (nodeId: string) => void;
  /** Zoom camera to center on the node */
  centerOnNode: (nodeId: string) => void;
  /** Set this node as the path finder source */
  setPathSource: (nodeId: string) => void;
  /** Highlight 1-hop neighbors of this node */
  highlightNeighborhood: (nodeId: string) => void;
  /** Copy account ID to clipboard */
  copyAccountId: (nodeId: string) => void;
  /** Temporarily hide this node from the graph */
  hideNode: (nodeId: string) => void;
}

export interface ContextMenuState {
  visible: boolean;
  x: number;
  y: number;
  nodeId: string;
  nodeLabel: string;
}

export const CONTEXT_MENU_INITIAL: ContextMenuState = {
  visible: false,
  x: 0,
  y: 0,
  nodeId: '',
  nodeLabel: '',
};

interface Props {
  state: ContextMenuState;
  actions: ContextMenuAction;
  onClose: () => void;
}

interface MenuItem {
  icon: React.ReactNode;
  label: string;
  onClick: () => void;
  separator?: false;
}

interface SeparatorItem {
  separator: true;
}

type MenuEntry = MenuItem | SeparatorItem;

function isSeparator(entry: MenuEntry): entry is SeparatorItem {
  return 'separator' in entry && entry.separator === true;
}

export function NodeContextMenu({ state, actions, onClose }: Props) {
  const menuRef = useRef<HTMLDivElement>(null);

  const handleKeyDown = useCallback(
    (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    },
    [onClose]
  );

  useEffect(() => {
    if (!state.visible) return;
    document.addEventListener('keydown', handleKeyDown);
    const handleClickOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        onClose();
      }
    };
    // Delay to avoid immediately closing from the right-click event
    const timer = setTimeout(() => {
      document.addEventListener('mousedown', handleClickOutside);
    }, 50);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      document.removeEventListener('mousedown', handleClickOutside);
      clearTimeout(timer);
    };
  }, [state.visible, handleKeyDown, onClose]);

  // Adjust position to keep menu within viewport
  useEffect(() => {
    if (!state.visible || !menuRef.current) return;
    const menu = menuRef.current;
    const rect = menu.getBoundingClientRect();
    const parent = menu.offsetParent as HTMLElement | null;
    if (!parent) return;
    const parentRect = parent.getBoundingClientRect();
    const maxX = parentRect.width - rect.width - 8;
    const maxY = parentRect.height - rect.height - 8;
    if (state.x > maxX) {
      menu.style.left = `${Math.max(8, maxX)}px`;
    }
    if (state.y > maxY) {
      menu.style.top = `${Math.max(8, maxY)}px`;
    }
  }, [state.visible, state.x, state.y]);

  if (!state.visible) return null;

  const entries: MenuEntry[] = [
    {
      icon: (
        <svg
          width="14"
          height="14"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M20 21v-2a4 4 0 00-4-4H8a4 4 0 00-4 4v2" />
          <circle cx="12" cy="7" r="4" />
        </svg>
      ),
      label: 'View Account',
      onClick: () => {
        actions.viewAccount(state.nodeId);
        onClose();
      },
    },
    {
      icon: (
        <svg
          width="14"
          height="14"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <circle cx="11" cy="11" r="8" />
          <path d="M21 21l-4.35-4.35" />
          <path d="M11 8v6M8 11h6" />
        </svg>
      ),
      label: 'View in Network (centered)',
      onClick: () => {
        actions.centerOnNode(state.nodeId);
        onClose();
      },
    },
    {
      icon: (
        <svg
          width="14"
          height="14"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M3 12h4l3-9 4 18 3-9h4" />
        </svg>
      ),
      label: 'Find Shortest Path From Here',
      onClick: () => {
        actions.setPathSource(state.nodeId);
        onClose();
      },
    },
    {
      icon: (
        <svg
          width="14"
          height="14"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <circle cx="12" cy="12" r="3" />
          <path d="M12 1v4M12 19v4M4.22 4.22l2.83 2.83M16.95 16.95l2.83 2.83M1 12h4M19 12h4M4.22 19.78l2.83-2.83M16.95 7.05l2.83-2.83" />
        </svg>
      ),
      label: 'Highlight Neighborhood',
      onClick: () => {
        actions.highlightNeighborhood(state.nodeId);
        onClose();
      },
    },
    {
      icon: (
        <svg
          width="14"
          height="14"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <rect x="9" y="9" width="13" height="13" rx="2" />
          <path d="M5 15H4a2 2 0 01-2-2V4a2 2 0 012-2h9a2 2 0 012 2v1" />
        </svg>
      ),
      label: 'Copy Account ID',
      onClick: () => {
        actions.copyAccountId(state.nodeId);
        onClose();
      },
    },
    { separator: true },
    {
      icon: (
        <svg
          width="14"
          height="14"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M17.94 17.94A10.07 10.07 0 0112 20c-7 0-11-8-11-8a18.45 18.45 0 015.06-5.94" />
          <path d="M9.9 4.24A9.12 9.12 0 0112 4c7 0 11 8 11 8a18.5 18.5 0 01-2.16 3.19" />
          <line x1="1" y1="1" x2="23" y2="23" />
        </svg>
      ),
      label: 'Hide Node',
      onClick: () => {
        actions.hideNode(state.nodeId);
        onClose();
      },
    },
  ];

  return (
    <div
      ref={menuRef}
      className="absolute z-[60] min-w-[220px] rounded-lg border border-border bg-surface-secondary shadow-2xl shadow-black/60"
      style={{ left: state.x, top: state.y }}
      onContextMenu={(e) => e.preventDefault()}
    >
      {/* Header with node label */}
      <div className="border-b border-border/50 px-3 py-2">
        <span className="truncate text-[11px] font-mono text-content-secondary">
          {state.nodeLabel}
        </span>
      </div>

      {/* Menu items */}
      <div className="py-1">
        {entries.map((entry, i) => {
          if (isSeparator(entry)) {
            return <div key={`sep-${i}`} className="my-1 border-t border-border/50" />;
          }
          return (
            <button
              key={entry.label}
              type="button"
              onClick={entry.onClick}
              className="flex w-full items-center gap-2.5 px-3 py-1.5 text-left text-xs text-content transition-colors hover:bg-white/[0.04] hover:text-white"
            >
              <span className="shrink-0 text-content-muted">{entry.icon}</span>
              <span>{entry.label}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
