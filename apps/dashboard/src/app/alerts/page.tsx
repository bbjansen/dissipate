import { Suspense } from 'react';
import { AlertFilterProvider } from '@/features/alerts/AlertFilterContext';
import { AlertsPageInner } from '@/features/alerts/alerts.page';
import { WorkspaceLoadingFallback } from '@/shared/components/WorkspaceLoadingFallback';

export default function AlertsPage() {
  return (
    <Suspense fallback={<WorkspaceLoadingFallback />}>
      <AlertFilterProvider>
        <AlertsPageInner />
      </AlertFilterProvider>
    </Suspense>
  );
}
