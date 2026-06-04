import { Suspense } from 'react';
import { NetworkContextProvider } from '@/features/network/NetworkContext';
import { NetworkPageInner } from '@/features/network/network.page';
import { WorkspaceLoadingFallback } from '@/shared/components/WorkspaceLoadingFallback';

export default function NetworkPage() {
  return (
    <Suspense fallback={<WorkspaceLoadingFallback />}>
      <NetworkContextProvider>
        <NetworkPageInner />
      </NetworkContextProvider>
    </Suspense>
  );
}
