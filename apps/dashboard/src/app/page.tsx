import { Suspense } from 'react';
import { HomePageInner } from '@/features/home/home.page';
import { WorkspaceLoadingFallback } from '@/shared/components/workspace-loading-fallback';

export default function HomePage() {
  return (
    <Suspense fallback={<WorkspaceLoadingFallback />}>
      <HomePageInner />
    </Suspense>
  );
}
