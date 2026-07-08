import { CircleCheck } from 'lucide-react';
import { InstallButton } from './install-button';

const TRUST_SIGNALS = [
  'No account required',
  'No data collected',
  'No tracking',
  'Open source',
] as const;

/**
 * Closing call to action: repeats the single primary install CTA and lands the
 * privacy-first trust signals right beside it.
 */
export function Cta() {
  return (
    <div className="border-t border-[var(--border-primary)]">
      <div className="max-w-3xl mx-auto px-6 py-12 text-center space-y-6">
        <h2 className="text-xl font-bold text-[var(--text-primary)]">
          Stop scrolling blind. Start seeing threats.
        </h2>

        <div className="flex flex-col items-center gap-4">
          <InstallButton showIcon={false} />
        </div>

        <div className="flex flex-wrap justify-center gap-x-6 gap-y-2 pt-4">
          {TRUST_SIGNALS.map((signal) => (
            <div key={signal} className="flex items-center gap-1.5">
              <CircleCheck className="h-3.5 w-3.5 text-emerald-400" strokeWidth={2} />
              <span className="text-[10px] text-[var(--text-muted)]">{signal}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
