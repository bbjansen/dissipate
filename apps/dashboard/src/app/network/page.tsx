import { Suspense } from 'react';
import { NetworkContextProvider } from '@/features/network/network-context';
import { NetworkPageInner } from '@/features/network/network.page';
import { WorkspaceLoadingFallback } from '@/shared/components/workspace-loading-fallback';

export default function NetworkPage() {
  return (
    <Suspense fallback={<WorkspaceLoadingFallback />}>
      <NetworkContextProvider>
        <NetworkPageInner />
      </NetworkContextProvider>
    </Suspense>
  );
}
