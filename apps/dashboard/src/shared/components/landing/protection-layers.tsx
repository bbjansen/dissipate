import Link from 'next/link';
import { Radar } from 'lucide-react';
import { ShieldIcon } from './shield-icon';

/**
 * The two-layer model: the required real-time extension firewall, plus the
 * optional server-side Threat Watcher that monitors your network while you're
 * away. Only rendered where a cross-link to /radar makes sense.
 */
export function ProtectionLayers() {
  return (
    <div className="border-t border-[var(--border-primary)]">
      <div className="max-w-3xl mx-auto px-6 py-12">
        <div className="text-center mb-8">
          <span className="text-[10px] font-bold uppercase tracking-[0.2em] text-[var(--text-muted)]">
            Two Layers of Protection
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/[0.05] p-6 ring-1 ring-emerald-500/10">
            <div className="flex items-center gap-3 mb-3">
              <ShieldIcon className="h-5 w-5" />
              <span className="text-sm font-semibold text-emerald-400">Extension</span>
              <span className="rounded-full bg-emerald-500/20 px-2 py-0.5 text-[9px] font-bold text-emerald-400">
                REQUIRED
              </span>
            </div>
            <p className="text-xs text-[var(--text-muted)] leading-relaxed">
              Real-time firewall. Blocks threats as you browse. Filters your feed. Runs locally.
            </p>
            <span className="inline-block mt-3 text-[10px] font-semibold text-emerald-400">
              Install above ↑
            </span>
          </div>
          <Link
            href="/radar"
            className="rounded-xl border border-blue-500/20 bg-blue-500/[0.03] p-6 transition-all hover:bg-blue-500/[0.06] hover:border-blue-500/30"
          >
            <div className="flex items-center gap-3 mb-3">
              <Radar className="h-5 w-5 text-blue-400" strokeWidth={1.5} />
              <span className="text-sm font-semibold text-blue-400">Threat Watcher</span>
              <span className="rounded-full bg-blue-500/20 px-2 py-0.5 text-[9px] font-bold text-blue-400">
                OPTIONAL
              </span>
            </div>
            <p className="text-xs text-[var(--text-muted)] leading-relaxed">
              Optional background monitoring. Connect an account to scan your network while you’re
              away and detect changes over time.
            </p>
            <span className="inline-block mt-3 text-[10px] font-semibold text-blue-400">
              Learn more →
            </span>
          </Link>
        </div>
      </div>
    </div>
  );
}
