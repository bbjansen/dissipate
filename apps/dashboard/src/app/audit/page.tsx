import { Suspense } from 'react';
import { AuthGate } from '@/shared/components/auth-gate';
import { AuditFilterProvider } from '@/features/audit/audit-filter-context';
import { AuditPageInner } from '@/features/audit/audit.page';
import { WorkspaceLoadingFallback } from '@/shared/components/workspace-loading-fallback';

export default function AuditPage() {
  return (
    <AuthGate
      requires="x-account"
      feature="Audit Log"
      preview="Review all platform actions for compliance and investigation"
    >
      <Suspense fallback={<WorkspaceLoadingFallback />}>
        <AuditFilterProvider>
          <AuditPageInner />
        </AuditFilterProvider>
      </Suspense>
    </AuthGate>
  );
}
