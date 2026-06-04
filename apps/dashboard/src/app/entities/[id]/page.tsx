'use client';

import { Suspense } from 'react';
import { useParams } from 'next/navigation';
import { EntityDetailProvider } from '@/features/entities/EntityDetailContext';
import { EntityDetailPageInner } from '@/features/entities/entity-detail.page';
import { WorkspaceLoadingFallback } from '@/shared/components/WorkspaceLoadingFallback';

export default function EntityDetailPage() {
  const { id } = useParams<{ id: string }>();
  const decodedId = decodeURIComponent(id);

  return (
    <Suspense fallback={<WorkspaceLoadingFallback />}>
      <EntityDetailProvider entityId={decodedId}>
        <EntityDetailPageInner entityId={decodedId} />
      </EntityDetailProvider>
    </Suspense>
  );
}
