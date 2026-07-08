import { Download, Power, ShieldCheck } from 'lucide-react';

const STEPS = [
  {
    n: 1,
    icon: Download,
    label: 'Add to your browser',
    hint: 'One click from the store. Free, and no account required.',
  },
  {
    n: 2,
    icon: Power,
    label: 'Pin it and turn it on',
    hint: 'The extension starts scanning your feeds instantly.',
  },
  {
    n: 3,
    icon: ShieldCheck,
    label: 'You’re protected',
    hint: 'This dashboard unlocks automatically — no refresh needed.',
  },
] as const;

/**
 * The three-step "how it works" strip. Reacts to live extension detection:
 * while we're still pinging, it reassures a visitor who just installed that
 * the page will unlock the moment the extension answers.
 */
export function HowItWorks({ detecting }: { detecting: boolean }) {
  return (
    <div className="max-w-3xl mx-auto px-6 py-10 border-t border-[var(--border-primary)]">
      <div className="text-center mb-8">
        <span className="text-[10px] font-bold uppercase tracking-[0.2em] text-cyan-400">
          Up and running in under a minute
        </span>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {STEPS.map((s) => (
          <div
            key={s.n}
            className="rounded-xl border border-[var(--border-primary)] bg-[var(--bg-card)] p-5 text-center"
          >
            <div className="mx-auto mb-3 flex h-10 w-10 items-center justify-center rounded-full border border-cyan-500/30 bg-cyan-500/10 text-cyan-400">
              <s.icon className="h-5 w-5" strokeWidth={1.75} />
            </div>
            <p className="text-[10px] font-bold uppercase tracking-wider text-cyan-400/70">
              Step {s.n}
            </p>
            <p className="mt-1 text-sm font-semibold text-[var(--text-primary)]">{s.label}</p>
            <p className="mt-1 text-[11px] text-[var(--text-muted)] leading-relaxed">{s.hint}</p>
          </div>
        ))}
      </div>
      {detecting && (
        <p className="mt-6 text-center text-[11px] text-[var(--text-muted)]">
          <span className="mr-1.5 inline-block h-1.5 w-1.5 animate-pulse rounded-full bg-cyan-400 align-middle" />
          Already installed it? Watching for the extension — this page unlocks the moment it turns
          on.
        </p>
      )}
    </div>
  );
}
