'use client';

import { Suspense } from 'react';
import { useParams } from 'next/navigation';
import { InvestigationDetailProvider } from '@/features/investigations/context/InvestigationDetailContext';
import { InvestigationDetailPageInner } from '@/features/investigations/investigation-detail.page';
import { WorkspaceLoadingFallback } from '@/shared/components/WorkspaceLoadingFallback';

export default function InvestigationDetailPage() {
  const { id } = useParams<{ id: string }>();

  return (
    <Suspense fallback={<WorkspaceLoadingFallback />}>
      <InvestigationDetailProvider investigationId={id}>
        <InvestigationDetailPageInner investigationId={id} />
      </InvestigationDetailProvider>
    </Suspense>
  );
}
