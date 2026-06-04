'use client';

import { Suspense } from 'react';
import { useParams } from 'next/navigation';
import { AccountDetailProvider } from '@/features/accounts/AccountDetailContext';
import { AccountDetailPageInner } from '@/features/accounts/account-detail.page';
import { WorkspaceLoadingFallback } from '@/shared/components/WorkspaceLoadingFallback';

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
