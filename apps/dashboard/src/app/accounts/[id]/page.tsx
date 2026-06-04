'use client';

import { Suspense } from 'react';
import { useParams } from 'next/navigation';
import { AccountDetailProvider } from '@/features/accounts/account-detail-context';
import { AccountDetailPageInner } from '@/features/accounts/account-detail.page';
import { WorkspaceLoadingFallback } from '@/shared/components/workspace-loading-fallback';

export default function AccountDetailPage() {
  const { id } = useParams<{ id: string }>();

  return (
    <Suspense fallback={<WorkspaceLoadingFallback />}>
      <AccountDetailProvider accountId={id}>
        <AccountDetailPageInner accountId={id} />
      </AccountDetailProvider>
    </Suspense>
  );
}
