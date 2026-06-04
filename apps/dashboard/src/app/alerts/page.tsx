import { Suspense } from 'react';
import { AlertFilterProvider } from '@/features/alerts/alert-filter-context';
import { AlertsPageInner } from '@/features/alerts/alerts.page';
import { WorkspaceLoadingFallback } from '@/shared/components/workspace-loading-fallback';

export default function AlertsPage() {
  return (
    <Suspense fallback={<WorkspaceLoadingFallback />}>
      <AlertFilterProvider>
        <AlertsPageInner />
      </AlertFilterProvider>
    </Suspense>
  );
}
