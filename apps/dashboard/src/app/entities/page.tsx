import { Suspense } from 'react';
import { EntityFilterProvider } from '@/features/entities/entity-filter-context';
import { EntitiesPageInner } from '@/features/entities/entities.page';
import { WorkspaceLoadingFallback } from '@/shared/components/workspace-loading-fallback';

export default function EntitiesPage() {
  return (
    <Suspense fallback={<WorkspaceLoadingFallback />}>
      <EntityFilterProvider>
        <EntitiesPageInner />
      </EntityFilterProvider>
    </Suspense>
  );
}
