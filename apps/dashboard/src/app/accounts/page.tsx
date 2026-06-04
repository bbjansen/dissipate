import { Suspense } from 'react';
import { AccountFilterProvider } from '@/features/accounts/account-filter-context';
import { AccountsPageInner } from '@/features/accounts/accounts.page';
import { WorkspaceLoadingFallback } from '@/shared/components/workspace-loading-fallback';

export default function AccountsPage() {
  return (
    <Suspense fallback={<WorkspaceLoadingFallback />}>
      <AccountFilterProvider>
        <AccountsPageInner />
      </AccountFilterProvider>
    </Suspense>
  );
}
