'use client';

import { useKeyboardShortcuts } from '@/shared/hooks/use-keyboard-shortcuts.hook';
import { ShortcutsHelpModal } from '@/shared/components/shortcuts-help-modal';

export function KeyboardShortcutsProvider() {
  const { helpOpen, closeHelp, shortcuts } = useKeyboardShortcuts();

  return <ShortcutsHelpModal open={helpOpen} onClose={closeHelp} shortcuts={shortcuts} />;
}
