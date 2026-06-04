'use client';

import { useEffect, useRef } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useAuthStore } from '@/shared/stores/auth.store';

export default function XCallbackClient() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const handleCallback = useAuthStore((s) => s.handleCallback);
  const processed = useRef(false);

  useEffect(() => {
    if (processed.current) return;
    processed.current = true;

    const code = searchParams.get('code');
    if (!code) {
      router.replace('/');
      return;
    }

    handleCallback(code)
      .then(() => {
        const returnUrl = sessionStorage.getItem('dissipate_return_url') ?? '/';
        sessionStorage.removeItem('dissipate_return_url');
        router.replace(returnUrl);
      })
      .catch(() => {
        router.replace('/?auth_error=1');
      });
  }, [searchParams, handleCallback, router]);

  return (
    <div className="flex h-full w-full items-center justify-center">
      <div className="flex flex-col items-center gap-4">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-[var(--accent-primary)] border-t-transparent" />
        <p className="text-sm text-[var(--text-secondary)]">Connecting your X account...</p>
      </div>
    </div>
  );
}
