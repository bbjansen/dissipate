import { Suspense } from 'react';
import { AuthGate } from '@/shared/components/auth-gate';
import { ActivityPageInner } from '@/features/activity/activity.page';
import { WorkspaceLoadingFallback } from '@/shared/components/workspace-loading-fallback';

export default function ActivityPage() {
  return (
    <AuthGate
      feature="Live Feed"
      preview="Real-time stream of enrichment findings from the detection pipeline"
      requires="extension"
    >
      <Suspense fallback={<WorkspaceLoadingFallback />}>
        <ActivityPageInner />
      </Suspense>
    </AuthGate>
  );
}
