import { Suspense } from 'react';
import { AuthGate } from '@/shared/components/AuthGate';
import { ActivityPageInner } from '@/features/activity/activity.page';
import { WorkspaceLoadingFallback } from '@/shared/components/WorkspaceLoadingFallback';

export default function ActivityPage() {
  return (
    <AuthGate
      feature="Live Feed"
      preview="Real-time stream of enrichment findings from the detection pipeline"
    >
      <Suspense fallback={<WorkspaceLoadingFallback />}>
        <ActivityPageInner />
      </Suspense>
    </AuthGate>
  );
}
