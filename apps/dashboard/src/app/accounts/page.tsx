import { Suspense } from 'react';
import { AccountFilterProvider } from '@/features/accounts/AccountFilterContext';
import { AccountsPageInner } from '@/features/accounts/accounts.page';
import { WorkspaceLoadingFallback } from '@/shared/components/WorkspaceLoadingFallback';

export default function AccountsPage() {
  return (
    <Suspense fallback={<WorkspaceLoadingFallback />}>
      <AccountFilterProvider>
        <AccountsPageInner />
      </AccountFilterProvider>
    </Suspense>
  );
}
