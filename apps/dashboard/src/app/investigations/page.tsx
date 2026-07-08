import { Suspense } from 'react';
import { AuthGate } from '@/shared/components/auth-gate';
import { InvestigationListFilterProvider } from '@/features/investigations/context/investigation-list-filter-context';
import { InvestigationsPageInner } from '@/features/investigations/investigations.page';
import { WorkspaceLoadingFallback } from '@/shared/components/workspace-loading-fallback';

export default function InvestigationsPage() {
  return (
    <AuthGate
      requires="x-account"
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
