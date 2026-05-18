'use client'

import { useKeyboardShortcuts } from '@/shared/hooks/useKeyboardShortcuts.hook'
import { ShortcutsHelpModal } from '@/shared/components/ShortcutsHelpModal'

export function KeyboardShortcutsProvider() {
  const { helpOpen, closeHelp, shortcuts } = useKeyboardShortcuts()

  return (
    <ShortcutsHelpModal
      open={helpOpen}
      onClose={closeHelp}
      shortcuts={shortcuts}
    />
  )
}
