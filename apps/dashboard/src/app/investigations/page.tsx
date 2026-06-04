import { Suspense } from 'react';
import { AuthGate } from '@/shared/components/AuthGate';
import { InvestigationListFilterProvider } from '@/features/investigations/context/InvestigationListFilterContext';
import { InvestigationsPageInner } from '@/features/investigations/investigations.page';
import { WorkspaceLoadingFallback } from '@/shared/components/WorkspaceLoadingFallback';

export default function InvestigationsPage() {
  return (
    <AuthGate
      feature="Investigations"
      preview="Build custom cases, track evidence, and collaborate on threat analysis"
    >
      <Suspense fallback={<WorkspaceLoadingFallback />}>
        <InvestigationListFilterProvider>
          <InvestigationsPageInner />
        </InvestigationListFilterProvider>
      </Suspense>
    </AuthGate>
  );
}
