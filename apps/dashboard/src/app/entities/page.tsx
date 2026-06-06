import { Suspense } from 'react';
import { EntityFilterProvider } from '@/features/entities/entity-filter-context';
import { EntitiesPageInner } from '@/features/entities/entities.page';
import { WorkspaceLoadingFallback } from '@/shared/components/workspace-loading-fallback';

// Opt out of static prerender: this page transitively imports `sigma`, which
// references the browser-only `WebGL2RenderingContext` at module load. Static
// prerender in a Node context throws `ReferenceError: WebGL2RenderingContext`.
// See sub-project: Next 15 migration.
export const dynamic = 'force-dynamic';

export default function EntitiesPage() {
  return (
    <Suspense fallback={<WorkspaceLoadingFallback />}>
      <EntityFilterProvider>
        <EntitiesPageInner />
      </EntityFilterProvider>
    </Suspense>
  );
}
