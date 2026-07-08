import { ShieldCheck } from 'lucide-react';

/**
 * The brief "extension detected — welcome" affirmation shown when detection
 * flips live from not-installed to installed, so the unlock feels intentional
 * rather than an abrupt swap into the app.
 */
export function WelcomeAffirmation() {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[var(--bg-primary)]">
      <div className="flex flex-col items-center gap-4 text-center animate-[pulse-subtle_2s_ease-in-out_infinite]">
        <div className="relative">
          <ShieldCheck className="h-14 w-14 text-emerald-400" strokeWidth={1.5} />
          <div className="absolute inset-0 rounded-full bg-emerald-500/20 blur-xl" />
        </div>
        <div>
          <p className="text-base font-semibold text-[var(--text-primary)]">Extension detected</p>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">
            You’re protected — opening your dashboard…
          </p>
        </div>
      </div>
    </div>
  );
}
