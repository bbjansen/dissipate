import { Suspense } from 'react';
import XCallbackClient from './x-callback-client';

export default function XCallbackPage() {
  return (
    <Suspense fallback={null}>
      <XCallbackClient />
    </Suspense>
  );
}
