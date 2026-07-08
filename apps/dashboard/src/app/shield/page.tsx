'use client';

import { ShieldPageInner } from '@/features/shield/shield.page';
import { useExtensionDetection } from '@/shared/hooks/use-extension-detection.hook';
import { LandingPage, ShieldIcon } from '@/shared/components/landing-page';

// ── Page Root ───────────────────────────────────────────────────────────────

export default function ExtensionPage() {
  const { state } = useExtensionDetection();

  if (state === 'detecting') {
    return (
      <div className="flex h-full items-center justify-center">
        <div className="flex flex-col items-center gap-4">
          <ShieldIcon className="h-12 w-12 animate-[pulse-subtle_2s_ease-in-out_infinite]" />
          <p className="text-sm text-[var(--text-secondary)]">Detecting extension...</p>
        </div>
      </div>
    );
  }

  if (state === 'not-installed') return <LandingPage />;
  if (state === 'installed') return <ShieldPageInner />;

  return null;
}
