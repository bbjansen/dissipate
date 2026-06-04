'use client';
/* eslint-disable @typescript-eslint/no-unused-vars -- TODO: sub-project D, ref docs/audits/2026-06-04-monorepo-refactor-gap-audit.md */

import { NodeContextMenu } from '../node-context-menu';
import type { ContextMenuAction, ContextMenuState } from '../node-context-menu';
import { CONTEXT_MENU_INITIAL } from '../node-context-menu';

interface GraphContextMenuProps {
  contextMenuActions?: ContextMenuAction;
  contextMenu: ContextMenuState;
  onClose: () => void;
}

export function GraphContextMenu({
  contextMenuActions,
  contextMenu,
  onClose,
}: GraphContextMenuProps) {
  if (!contextMenuActions) return null;

  return <NodeContextMenu state={contextMenu} actions={contextMenuActions} onClose={onClose} />;
}
