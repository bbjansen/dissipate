import { Suspense } from 'react';
import { AuthGate } from '@/shared/components/AuthGate';
import { AuditFilterProvider } from '@/features/audit/AuditFilterContext';
import { AuditPageInner } from '@/features/audit/audit.page';
import { WorkspaceLoadingFallback } from '@/shared/components/WorkspaceLoadingFallback';

export default function AuditPage() {
  return (
    <AuthGate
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
