'use client';

import { Suspense } from 'react';
import { useParams } from 'next/navigation';
import { EntityDetailProvider } from '@/features/entities/entity-detail-context';
import { EntityDetailPageInner } from '@/features/entities/entity-detail.page';
import { WorkspaceLoadingFallback } from '@/shared/components/workspace-loading-fallback';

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
