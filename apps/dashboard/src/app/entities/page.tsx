import { Suspense } from 'react';
import { EntityFilterProvider } from '@/features/entities/EntityFilterContext';
import { EntitiesPageInner } from '@/features/entities/entities.page';
import { WorkspaceLoadingFallback } from '@/shared/components/WorkspaceLoadingFallback';

export default function EntitiesPage() {
  return (
    <Suspense fallback={<WorkspaceLoadingFallback />}>
      <EntityFilterProvider>
        <EntitiesPageInner />
      </EntityFilterProvider>
    </Suspense>
  );
}
