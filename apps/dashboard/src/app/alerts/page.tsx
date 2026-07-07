import { Suspense } from 'react';
import { AuthGate } from '@/shared/components/auth-gate';
import { AlertFilterProvider } from '@/features/alerts/alert-filter-context';
import { AlertsPageInner } from '@/features/alerts/alerts.page';
import { WorkspaceLoadingFallback } from '@/shared/components/workspace-loading-fallback';

export default function AlertsPage() {
  return (
    <AuthGate
      feature="Alert Center"
      preview="Real-time threat alerts and response tracking"
      requires="extension"
    >
      <Suspense fallback={<WorkspaceLoadingFallback />}>
        <AlertFilterProvider>
          <AlertsPageInner />
        </AlertFilterProvider>
      </Suspense>
    </AuthGate>
  );
}
