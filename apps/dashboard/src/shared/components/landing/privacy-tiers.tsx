const TIERS = [
  {
    tier: 'Tier 1',
    name: 'Local Only',
    description: 'Nothing leaves your device. Ever. No account needed.',
    badge: 'Default',
    accent: 'emerald',
  },
  {
    tier: 'Tier 2',
    name: 'Server Sync',
    description: 'Pseudonymized data syncs. Earn tokens. Get enriched insights.',
    badge: 'Opt-in',
    accent: 'blue',
  },
  {
    tier: 'Tier 3',
    name: 'Anonymous',
    description: 'Cryptographic aggregation. Maximum privacy + collective benefit.',
    badge: 'Opt-in',
    accent: 'purple',
  },
] as const;

// Static class maps so Tailwind can see every utility at build time.
const ACCENT = {
  emerald: {
    card: 'border-emerald-500/20 bg-emerald-500/[0.03]',
    ring: 'bg-emerald-500/10',
    dot: 'bg-emerald-400',
    label: 'text-emerald-400',
  },
  blue: {
    card: 'border-blue-500/20 bg-blue-500/[0.03]',
    ring: 'bg-blue-500/10',
    dot: 'bg-blue-400',
    label: 'text-blue-400',
  },
  purple: {
    card: 'border-purple-500/20 bg-purple-500/[0.03]',
    ring: 'bg-purple-500/10',
    dot: 'bg-purple-400',
    label: 'text-purple-400',
  },
} as const;

/**
 * The privacy architecture: local-first by default, with opt-in server tiers.
 * A core trust signal for a security product — nothing is sent anywhere unless
 * the user explicitly chooses to.
 */
export function PrivacyTiers() {
  return (
    <div className="border-t border-[var(--border-primary)]">
      <div className="max-w-3xl mx-auto px-6 py-12">
        <div className="text-center mb-8">
          <span className="text-[10px] font-bold uppercase tracking-[0.2em] text-emerald-400">
            Privacy Architecture
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          {TIERS.map((t) => {
            const a = ACCENT[t.accent];
            return (
              <div key={t.tier} className={`rounded-xl border ${a.card} p-5 text-center`}>
                <div className="flex justify-center mb-3">
                  <div className={`h-10 w-10 rounded-full ${a.ring} flex items-center justify-center`}>
                    <div className={`h-3 w-3 rounded-full ${a.dot}`} />
                  </div>
                </div>
                <p className="text-sm font-semibold text-[var(--text-primary)]">{t.tier}</p>
                <p className={`text-[10px] font-bold uppercase tracking-wider ${a.label} mt-1`}>
                  {t.name}
                </p>
                <p className="text-[10px] text-[var(--text-muted)] mt-2 leading-relaxed">
                  {t.description}
                </p>
                <p className={`text-[10px] font-semibold ${a.label} mt-3`}>{t.badge}</p>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
