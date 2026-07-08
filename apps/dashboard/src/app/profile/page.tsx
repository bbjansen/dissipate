'use client';

import { useAuthStore } from '@/shared/stores/auth.store';
import { useExtensionDetection } from '@/shared/hooks/use-extension-detection.hook';
import { useShieldRpc } from '@/features/shield/hooks/use-shield-rpc';
import { DownloadExtensionButton } from '@/shared/components/download-extension-button';
import { ConnectXButton } from '@/shared/components/connect-x-button';

function formatCompact(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K`;
  return String(n);
}

function StatCard({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg border border-[var(--border-primary)] bg-[var(--bg-card)] p-3">
      <span className="text-[10px] font-medium tracking-widest text-[var(--text-muted)] uppercase">
        {label}
      </span>
      <p className="mt-1 text-lg font-mono font-semibold text-[var(--text-primary)]">{value}</p>
    </div>
  );
}

function TierBadge({ tier }: { tier: number }) {
  const label = tier <= 0 ? 'Not detected' : `Tier ${tier}`;
  const cls =
    tier <= 0
      ? 'bg-[var(--bg-secondary)] text-[var(--text-muted)]'
      : 'bg-[var(--accent-primary)]/10 text-[var(--accent-primary)]';
  return (
    <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ${cls}`}>
      {label}
    </span>
  );
}

export default function ProfilePage() {
  const { installed, state } = useExtensionDetection();
  const user = useAuthStore((s) => s.user);
  const logout = useAuthStore((s) => s.logout);

  const { data: settings } = useShieldRpc<{ tier: number }>('getSettings', undefined, {
    enabled: installed,
  });

  const detecting = state === 'detecting';
  const tier = settings?.tier ?? user?.collector_tier ?? 0;

  if (detecting) {
    return (
      <div className="flex h-full items-center justify-center">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-[var(--accent-primary)] border-t-transparent" />
      </div>
    );
  }

  // No extension and no linked account — the extension is the way in.
  if (!installed && !user) {
    return (
      <div className="mx-auto max-w-xl px-6 py-16 text-center">
        <h1 className="text-2xl font-bold text-[var(--text-primary)]">Your collector profile</h1>
        <p className="mx-auto mt-3 max-w-md text-sm text-[var(--text-secondary)]">
          Install the browser extension to start protecting your feed and contributing to
          coordinated-behavior detection — on any supported platform. No account required.
        </p>
        <div className="mt-6 flex flex-col items-center gap-3">
          <DownloadExtensionButton size="lg" />
          <div className="flex items-center gap-2 text-[10px] uppercase tracking-widest text-[var(--text-muted)]">
            <span className="h-px w-8 bg-[var(--border-primary)]" />
            optional
            <span className="h-px w-8 bg-[var(--border-primary)]" />
          </div>
          <ConnectXButton size="sm" />
          <p className="max-w-xs text-xs text-[var(--text-muted)]">
            Linking an account is optional — it just adds your own feed to what the extension can
            analyze.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-2xl px-6 py-10">
      <h1 className="text-xl font-bold text-[var(--text-primary)]">Your collector</h1>
      <p className="mt-1 text-sm text-[var(--text-secondary)]">
        Your identity here is the extension — platform-agnostic, no account needed.
      </p>

      {/* Extension / collector identity — the primary identity */}
      <div className="mt-6 rounded-lg border border-[var(--border-primary)] bg-[var(--bg-card)] p-5">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-[var(--text-primary)]">Extension</h2>
          <span
            className={`inline-flex items-center gap-1.5 text-xs font-medium ${
              installed ? 'text-emerald-400' : 'text-[var(--text-muted)]'
            }`}
          >
            <span
              className={`h-1.5 w-1.5 rounded-full ${installed ? 'bg-emerald-400' : 'bg-[var(--text-muted)]'}`}
            />
            {installed ? 'Installed' : 'Not detected'}
          </span>
        </div>
        <div className="mt-4 grid grid-cols-2 gap-4">
          <div>
            <span className="text-[10px] font-medium tracking-widest text-[var(--text-muted)] uppercase">
              Tier
            </span>
            <div className="mt-1">
              <TierBadge tier={tier} />
            </div>
          </div>
          {user && (
            <StatCard label="Token Balance" value={formatCompact(user.token_balance ?? 0)} />
          )}
        </div>
        {!installed && (
          <div className="mt-4">
            <DownloadExtensionButton size="sm" label="Install the extension" />
          </div>
        )}
      </div>

      {/* Linked account — optional enrichment, shown only when connected */}
      {user ? (
        <div className="mt-6 rounded-lg border border-[var(--border-primary)] bg-[var(--bg-card)] p-5">
          <h2 className="text-sm font-semibold text-[var(--text-primary)]">Linked account</h2>
          <div className="mt-3 flex items-center gap-4">
            {user.x_avatar_url && (
              <img
                src={user.x_avatar_url}
                alt=""
                className="h-12 w-12 rounded-full border border-[var(--border-primary)]"
              />
            )}
            <div className="min-w-0">
              <p className="truncate text-sm font-medium text-[var(--text-primary)]">
                {user.x_display_name ?? user.x_handle}
              </p>
              <p className="truncate text-xs text-[var(--text-secondary)]">
                X · @{user.x_handle}
                {user.x_verified && <span className="ml-1 text-blue-400">✓</span>}
              </p>
            </div>
            <button
              type="button"
              onClick={logout}
              className="ml-auto shrink-0 rounded-lg border border-[var(--border-primary)] px-3 py-1.5 text-xs text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-card-hover)]"
            >
              Unlink
            </button>
          </div>
        </div>
      ) : (
        <div className="mt-6 rounded-lg border border-dashed border-[var(--border-primary)] p-5">
          <div className="flex items-center justify-between gap-4">
            <div>
              <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                Link an account (optional)
              </h2>
              <p className="mt-1 text-xs text-[var(--text-secondary)]">
                Add your own feed to what the extension analyzes. Not required to use the collector.
              </p>
            </div>
            <ConnectXButton size="sm" className="shrink-0" />
          </div>
        </div>
      )}
    </div>
  );
}
