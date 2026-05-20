'use client'

import { NodeContextMenu } from '../NodeContextMenu'
import type { ContextMenuAction, ContextMenuState } from '../NodeContextMenu'
import { CONTEXT_MENU_INITIAL } from '../NodeContextMenu'

interface GraphContextMenuProps {
  contextMenuActions?: ContextMenuAction
  contextMenu: ContextMenuState
  onClose: () => void
}

export function GraphContextMenu({ contextMenuActions, contextMenu, onClose }: GraphContextMenuProps) {
  if (!contextMenuActions) return null

  return (
    <NodeContextMenu
      state={contextMenu}
      actions={contextMenuActions}
      onClose={onClose}
    />
  )
}
