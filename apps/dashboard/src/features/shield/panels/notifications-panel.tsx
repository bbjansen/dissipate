/* eslint-disable max-lines -- TODO: sub-project D, ref docs/audits/2026-06-04-monorepo-refactor-gap-audit.md */
'use client';

import { useShieldRpc, useShieldMutation } from '../hooks/use-shield-rpc';

interface Settings {
  tier: number;
  filters: unknown[];
  notifications: {
    bot_detected?: boolean;
    scam_link?: boolean;
    coordinated_activity?: boolean;
    new_campaign?: boolean;
    severity_threshold?: number;
  };
  overlayEnabled: boolean;
  overlayMinSeverity: string;
}

const ALERT_TYPES = [
  {
    key: 'bot_detected',
    label: 'Bot Detected',
    description: 'When a bot account appears in your timeline',
  },
  { key: 'scam_link', label: 'Scam Link', description: 'When a suspicious URL is detected' },
  {
    key: 'coordinated_activity',
    label: 'Coordinated Activity',
    description: 'When co-action patterns are detected',
  },
  {
    key: 'new_campaign',
    label: 'New Campaign',
    description: 'When a new campaign targets your network',
  },
] as const;

const ALERT_ICONS: Record<string, React.ReactNode> = {
  bot_detected: (
    <svg
      className="h-4 w-4 text-[var(--accent-primary)]"
      fill="none"
      viewBox="0 0 24 24"
      stroke="currentColor"
      strokeWidth={1.5}
    >
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M8.25 3v1.5M4.5 8.25H3m18 0h-1.5M4.5 12H3m18 0h-1.5m-15 3.75H3m18 0h-1.5M8.25 19.5V21M12 3v1.5m0 15V21m3.75-18v1.5m0 15V21m-9-1.5h10.5a2.25 2.25 0 0 0 2.25-2.25V6.75a2.25 2.25 0 0 0-2.25-2.25H6.75A2.25 2.25 0 0 0 4.5 6.75v10.5a2.25 2.25 0 0 0 2.25 2.25Zm.75-12h9v9h-9v-9Z"
      />
    </svg>
  ),
  scam_link: (
    <svg
      className="h-4 w-4 text-[var(--accent-warning)]"
      fill="none"
      viewBox="0 0 24 24"
      stroke="currentColor"
      strokeWidth={1.5}
    >
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M13.19 8.688a4.5 4.5 0 0 1 1.242 7.244l-4.5 4.5a4.5 4.5 0 0 1-6.364-6.364l1.757-1.757m13.35-.622 1.757-1.757a4.5 4.5 0 0 0-6.364-6.364l-4.5 4.5a4.5 4.5 0 0 0 1.242 7.244"
      />
    </svg>
  ),
  coordinated_activity: (
    <svg
      className="h-4 w-4 text-[var(--accent-danger)]"
      fill="none"
      viewBox="0 0 24 24"
      stroke="currentColor"
      strokeWidth={1.5}
    >
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M7.5 21 3 16.5m0 0L7.5 12M3 16.5h13.5m0-13.5L21 7.5m0 0L16.5 12M21 7.5H7.5"
      />
    </svg>
  ),
  new_campaign: (
    <svg
      className="h-4 w-4 text-purple-400"
      fill="none"
      viewBox="0 0 24 24"
      stroke="currentColor"
      strokeWidth={1.5}
    >
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M3 13.125C3 12.504 3.504 12 4.125 12h2.25c.621 0 1.125.504 1.125 1.125v6.75C7.5 20.496 6.996 21 6.375 21h-2.25A1.125 1.125 0 0 1 3 19.875v-6.75ZM9.75 8.625c0-.621.504-1.125 1.125-1.125h2.25c.621 0 1.125.504 1.125 1.125v11.25c0 .621-.504 1.125-1.125 1.125h-2.25a1.125 1.125 0 0 1-1.125-1.125V8.625ZM16.5 4.125c0-.621.504-1.125 1.125-1.125h2.25C20.496 3 21 3.504 21 4.125v15.75c0 .621-.504 1.125-1.125 1.125h-2.25a1.125 1.125 0 0 1-1.125-1.125V4.125Z"
      />
    </svg>
  ),
};

export function NotificationsPanel() {
  const { data: settings, isLoading, error } = useShieldRpc<Settings>('getSettings');
  const updateMutation = useShieldMutation('updateSettings');

  const notifications = settings?.notifications ?? {};
  const overlayEnabled = settings?.overlayEnabled ?? true;
  const overlayMinSeverity = settings?.overlayMinSeverity ?? 'low';

  function toggle(key: string) {
    const updated = { ...notifications, [key]: !notifications[key as keyof typeof notifications] };
    updateMutation.mutate({ notifications: updated });
  }

  function setThreshold(value: number) {
    updateMutation.mutate({ notifications: { ...notifications, severity_threshold: value } });
  }

  function toggleOverlay() {
    updateMutation.mutate({ overlayEnabled: !overlayEnabled });
  }

  function setOverlaySeverity(value: string) {
    updateMutation.mutate({ overlayMinSeverity: value });
  }

  if (isLoading) {
    return (
      <div className="flex h-full items-center justify-center">
        <div className="h-5 w-5 animate-spin rounded-full border-2 border-[var(--accent-primary)] border-t-transparent" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-2 p-4">
        <svg
          className="h-8 w-8 text-[var(--accent-danger)]"
          fill="none"
          viewBox="0 0 24 24"
          stroke="currentColor"
          strokeWidth={1.5}
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M12 9v3.75m9-.75a9 9 0 1 1-18 0 9 9 0 0 1 18 0Zm-9 3.75h.008v.008H12v-.008Z"
          />
        </svg>
        <p className="text-xs text-[var(--accent-danger)] text-center">
          Failed to load notification settings
        </p>
        <p className="text-[10px] text-[var(--text-muted)] text-center">{error.message}</p>
      </div>
    );
  }

  // severity_threshold comes from an untyped settings blob; `as number` would
  // let a string through to the range <input>, tripping a React warning and a
  // NaN slider. Coerce and fall back to 50 for any non-finite value.
  const parsedThreshold = Number(notifications.severity_threshold);
  const threshold = Number.isFinite(parsedThreshold) ? parsedThreshold : 50;

  return (
    <div className="h-full overflow-y-auto p-4 space-y-4">
      {/* Overlay settings */}
      <span className="text-[10px] font-bold uppercase tracking-widest text-[var(--text-muted)]">
        Risk Overlay
      </span>

      <div className="space-y-2">
        <button
          type="button"
          onClick={toggleOverlay}
          className={`flex w-full items-center gap-3 rounded-lg border px-3 py-2.5 text-left transition-all duration-200 ${
            overlayEnabled
              ? 'border-[var(--accent-primary)]/30 bg-[var(--accent-primary)]/[0.03]'
              : 'border-[var(--border-primary)] bg-[var(--bg-card)] opacity-60'
          }`}
        >
          <span className="shrink-0">
            <svg
              className="h-4 w-4 text-[var(--accent-primary)]"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth={1.5}
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M2.036 12.322a1.012 1.012 0 0 1 0-.639C3.423 7.51 7.36 4.5 12 4.5c4.638 0 8.573 3.007 9.963 7.178.07.207.07.431 0 .639C20.577 16.49 16.64 19.5 12 19.5c-4.638 0-8.573-3.007-9.963-7.178Z"
              />
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z"
              />
            </svg>
          </span>
          <div className="flex-1 min-w-0">
            <p className="text-xs font-semibold text-[var(--text-primary)]">
              Show risk indicators on X.com
            </p>
            <p className="text-[10px] text-[var(--text-muted)] truncate">
              Highlight flagged accounts with colored rings and badges
            </p>
          </div>
          <div
            className={`h-5 w-9 rounded-full transition-colors duration-200 flex items-center px-0.5 shrink-0 ${
              overlayEnabled ? 'bg-[var(--accent-primary)]' : 'bg-[var(--bg-subtle)]'
            }`}
          >
            <div
              className={`h-4 w-4 rounded-full bg-white shadow-sm transition-transform duration-200 ${
                overlayEnabled ? 'translate-x-4' : 'translate-x-0'
              }`}
            />
          </div>
        </button>

        {overlayEnabled && (
          <div className="flex items-center gap-2 rounded-lg border border-[var(--border-primary)] bg-[var(--bg-card)] px-3 py-2.5">
            <span className="text-[10px] text-[var(--text-muted)] shrink-0">Min severity</span>
            <select
              value={overlayMinSeverity}
              onChange={(e) => setOverlaySeverity(e.target.value)}
              className="flex-1 rounded border border-[var(--border-primary)] bg-[var(--bg-subtle)] px-2 py-1 text-xs text-[var(--text-primary)] outline-none focus:border-[var(--accent-primary)]"
            >
              <option value="low">Low (show all)</option>
              <option value="medium">Medium</option>
              <option value="high">High</option>
              <option value="critical">Critical only</option>
            </select>
          </div>
        )}
      </div>

      <span className="text-[10px] font-bold uppercase tracking-widest text-[var(--text-muted)]">
        Alert Types
      </span>

      <div className="space-y-2">
        {ALERT_TYPES.map(({ key, label, description }) => {
          const enabled = notifications[key as keyof typeof notifications] ?? true;
          return (
            <button
              key={key}
              type="button"
              onClick={() => toggle(key)}
              className={`flex w-full items-center gap-3 rounded-lg border px-3 py-2.5 text-left transition-all duration-200 ${
                enabled
                  ? 'border-[var(--accent-primary)]/30 bg-[var(--accent-primary)]/[0.03]'
                  : 'border-[var(--border-primary)] bg-[var(--bg-card)] opacity-60'
              }`}
            >
              <span className="shrink-0">{ALERT_ICONS[key]}</span>
              <div className="flex-1 min-w-0">
                <p className="text-xs font-semibold text-[var(--text-primary)]">{label}</p>
                <p className="text-[10px] text-[var(--text-muted)] truncate">{description}</p>
              </div>
              <div
                className={`h-5 w-9 rounded-full transition-colors duration-200 flex items-center px-0.5 shrink-0 ${
                  enabled ? 'bg-[var(--accent-primary)]' : 'bg-[var(--bg-subtle)]'
                }`}
              >
                <div
                  className={`h-4 w-4 rounded-full bg-white shadow-sm transition-transform duration-200 ${
                    enabled ? 'translate-x-4' : 'translate-x-0'
                  }`}
                />
              </div>
            </button>
          );
        })}
      </div>

      {/* Severity threshold */}
      <div className="pt-2">
        <div className="flex items-center justify-between mb-2">
          <span className="text-[10px] font-bold uppercase tracking-widest text-[var(--text-muted)]">
            Minimum Severity
          </span>
          <span className="text-xs font-mono text-[var(--text-primary)]">{threshold}%</span>
        </div>
        <input
          type="range"
          min="0"
          max="100"
          value={threshold}
          onChange={(e) => setThreshold(Number(e.target.value))}
          className="w-full h-1.5 rounded-full appearance-none bg-[var(--bg-subtle)] accent-[var(--accent-primary)]"
        />
        <div className="flex justify-between mt-1">
          <span className="text-[9px] text-[var(--text-muted)]">All threats</span>
          <span className="text-[9px] text-[var(--text-muted)]">Critical only</span>
        </div>
      </div>
    </div>
  );
}
