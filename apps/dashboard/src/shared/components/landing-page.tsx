'use client';

import { useExtensionDetection } from '@/shared/hooks/use-extension-detection.hook';
import { Hero, HowItWorks, Features, PrivacyTiers, ProtectionLayers, Cta } from './landing/index';

// Re-export from the extracted home so existing importers (extension-gate,
// shield/page) keep resolving these from this module.
export { ShieldIcon, WelcomeAffirmation } from './landing/index';

/**
 * The single extension-first onboarding surface. Shown by the top-level
 * ExtensionGate (whole app) and by the Shield page when the extension isn't
 * detected yet. Composed from focused sections in ./landing.
 *
 * All protection runs locally; connecting an account is an optional upsell that
 * only lights up Radar + personal Shield — surfaced via {@link ProtectionLayers},
 * which is gated behind `showRadarCrossLink`.
 */
export function LandingPage({ showRadarCrossLink = true }: { showRadarCrossLink?: boolean }) {
  const { state } = useExtensionDetection();
  const detecting = state === 'detecting';

  return (
    <div className="h-full overflow-y-auto">
      <Hero />
      <HowItWorks detecting={detecting} />
      <Features />
      <PrivacyTiers />
      {showRadarCrossLink && <ProtectionLayers />}
      <Cta />
    </div>
  );
}
