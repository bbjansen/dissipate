'use client';

import { LucideIcon } from '@/shared/components/lucide-icon';

/** Shared empty state for the workspace-native panels. */
export function NativePanelEmptyState({ icon, message }: { icon: string; message: string }) {
  return (
    <div className="flex h-full flex-col items-center justify-center gap-2 p-6 text-center">
      <LucideIcon name={icon} className="h-6 w-6 text-content-muted" />
      <p className="text-xs text-content-muted">{message}</p>
    </div>
  );
}
