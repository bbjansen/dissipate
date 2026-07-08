import { Radar, Filter, BellRing, Activity, BadgeCheck, Lock, type LucideIcon } from 'lucide-react';

// ── Feature Card ────────────────────────────────────────────────────────────

interface Feature {
  icon: LucideIcon;
  title: string;
  description: string;
  tag?: string;
}

function FeatureCard({ icon: Icon, title, description, tag }: Feature) {
  return (
    <div className="group relative rounded-xl border border-[var(--border-primary)] bg-[var(--bg-card)] p-5 transition-all duration-300 hover:border-cyan-500/30 hover:bg-[var(--bg-card-hover)]">
      {tag && (
        <span className="absolute -top-2.5 right-4 rounded-full bg-cyan-500/10 border border-cyan-500/20 px-2.5 py-0.5 text-[9px] font-bold uppercase tracking-widest text-cyan-400">
          {tag}
        </span>
      )}
      <div className="flex items-start gap-4">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[var(--bg-subtle)] border border-[var(--border-primary)] text-cyan-400 transition-colors group-hover:border-cyan-500/30">
          <Icon className="h-5 w-5" strokeWidth={1.5} />
        </div>
        <div>
          <h3 className="text-sm font-semibold text-[var(--text-primary)]">{title}</h3>
          <p className="mt-1 text-xs text-[var(--text-muted)] leading-relaxed">{description}</p>
        </div>
      </div>
    </div>
  );
}

const FEATURES: readonly Feature[] = [
  {
    icon: Radar,
    title: 'Real-time threat detection',
    description:
      'Flags bots, scams, phishing links, and coordinated manipulation as they appear in your timeline — with instant alerts.',
  },
  {
    icon: Filter,
    title: 'Smart feed filtering',
    description:
      'Automatically hides spam, scam accounts, and malicious content from your timeline. Configurable sensitivity and whitelist controls.',
    tag: 'Power Tool',
  },
  {
    icon: BellRing,
    title: 'Notification alerts',
    description:
      'Get warned instantly when you interact with flagged accounts, click suspicious links, or encounter coordinated campaigns.',
  },
  {
    icon: Activity,
    title: 'Feed health dashboard',
    description:
      'See your personal threat landscape — feed health score, bots detected, narrative exposure, and suspicious interaction tracking.',
  },
  {
    icon: BadgeCheck,
    title: 'Account risk badges',
    description:
      'Risk scores overlaid directly on profiles and posts. Know at a glance who’s suspicious before you engage.',
    tag: 'Coming Soon',
  },
  {
    icon: Lock,
    title: '100% private by default',
    description:
      'All analysis runs locally in your browser. No data sent anywhere. No account required — server enrichment is opt-in only.',
  },
];

/** The "what you get" feature grid — the core capabilities of the extension. */
export function Features() {
  return (
    <div className="max-w-3xl mx-auto px-6 py-12">
      <div className="text-center mb-8">
        <span className="text-[10px] font-bold uppercase tracking-[0.2em] text-cyan-400">
          What You Get
        </span>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {FEATURES.map((f) => (
          <FeatureCard
            key={f.title}
            icon={f.icon}
            title={f.title}
            description={f.description}
            tag={f.tag}
          />
        ))}
      </div>
    </div>
  );
}
