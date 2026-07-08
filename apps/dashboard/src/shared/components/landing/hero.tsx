import {
  Bot,
  ShieldOff,
  Fish,
  Megaphone,
  Landmark,
  Users,
  Bug,
  DatabaseZap,
  type LucideIcon,
} from 'lucide-react';
import { ShieldIcon } from './shield-icon';
import { InstallButton } from './install-button';
import { SUPPORTED_PLATFORMS } from './constants';

// ── Threat Type Badge ───────────────────────────────────────────────────────

function ThreatBadge({
  icon: Icon,
  label,
  color,
}: {
  icon: LucideIcon;
  label: string;
  color: string;
}) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[10px] font-semibold ${color}`}
    >
      <Icon className="h-3 w-3" />
      {label}
    </span>
  );
}

const THREATS = [
  { icon: Bot, label: 'Bot Networks', color: 'bg-red-500/10 text-red-400' },
  { icon: ShieldOff, label: 'Scams', color: 'bg-amber-500/10 text-amber-400' },
  { icon: Fish, label: 'Phishing', color: 'bg-orange-500/10 text-orange-400' },
  { icon: Megaphone, label: 'Propaganda', color: 'bg-purple-500/10 text-purple-400' },
  { icon: Landmark, label: 'State Actors', color: 'bg-rose-500/10 text-rose-400' },
  { icon: Users, label: 'Coordinated Attacks', color: 'bg-blue-500/10 text-blue-400' },
  { icon: Bug, label: 'Malware', color: 'bg-red-500/10 text-red-400' },
  { icon: DatabaseZap, label: 'Data Leaks', color: 'bg-yellow-500/10 text-yellow-400' },
] as const;

/**
 * Above-the-fold: the shield mark, a one-line value proposition, the threat
 * surface it covers, the platforms it runs on, and the single primary install
 * CTA. First thing a first-time visitor sees.
 */
export function Hero() {
  return (
    <div className="relative overflow-hidden border-b border-[var(--border-primary)]">
      <div className="absolute inset-0 pointer-events-none">
        <div className="absolute top-0 left-1/2 -translate-x-1/2 h-[500px] w-[800px] rounded-full bg-cyan-500/[0.03] blur-[120px]" />
        <div className="absolute bottom-0 right-0 h-[300px] w-[400px] rounded-full bg-cyan-500/[0.02] blur-[80px]" />
      </div>

      <div className="relative max-w-3xl mx-auto px-6 py-16 text-center">
        <div className="flex justify-center mb-8">
          <div className="relative">
            <ShieldIcon className="h-20 w-20 animate-[pulse-subtle_3s_ease-in-out_infinite]" />
            <div className="absolute inset-0 h-20 w-20 rounded-full bg-cyan-500/10 blur-xl animate-[pulse-subtle_3s_ease-in-out_infinite]" />
          </div>
        </div>

        <span className="inline-block mb-4 rounded-full border border-cyan-500/20 bg-cyan-500/[0.06] px-3 py-1 text-[10px] font-bold uppercase tracking-[0.2em] text-cyan-400">
          A firewall for your feed
        </span>

        <h1 className="text-3xl font-bold text-[var(--text-primary)] tracking-tight sm:text-4xl">
          See the threats hiding in your timeline
        </h1>
        <p className="mt-4 text-sm text-[var(--text-secondary)] leading-relaxed max-w-xl mx-auto">
          Dissipate is a browser extension that scans every feed you scroll in real time — flagging
          bots, scams, coordinated manipulation, and malicious accounts before they reach you. Every
          check runs locally on your device. No account, no tracking, nothing leaves your browser.
        </p>

        <div className="mt-6 flex flex-wrap justify-center gap-2">
          {THREATS.map((t) => (
            <ThreatBadge key={t.label} icon={t.icon} label={t.label} color={t.color} />
          ))}
        </div>

        <div className="mt-10 flex flex-col items-center gap-3">
          <InstallButton />
          <span className="text-[10px] text-[var(--text-muted)]">
            Works on Chrome, Edge, Brave, and all Chromium browsers
          </span>
        </div>

        <p className="mt-8 text-[11px] text-[var(--text-muted)]">
          Protects your feeds on{' '}
          <span className="font-semibold text-[var(--text-secondary)]">
            {SUPPORTED_PLATFORMS.join(' · ')}
          </span>
        </p>
      </div>
    </div>
  );
}
