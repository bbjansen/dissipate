'use client';

import { useShieldRpc, useShieldMutation } from '../hooks/useShieldRpc';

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
}

const ALERT_TYPES = [
  { key: 'bot_detected', label: 'Bot Detected', description: 'When a bot account appears in your timeline', icon: '🤖' },
  { key: 'scam_link', label: 'Scam Link', description: 'When a suspicious URL is detected', icon: '🔗' },
  { key: 'coordinated_activity', label: 'Coordinated Activity', description: 'When co-action patterns are detected', icon: '🎯' },
  { key: 'new_campaign', label: 'New Campaign', description: 'When a new campaign targets your network', icon: '📡' },
] as const;

export function NotificationsPanel() {
  const { data: settings, isLoading } = useShieldRpc<Settings>('getSettings');
  const updateMutation = useShieldMutation('updateSettings');

  const notifications = settings?.notifications ?? {};

  function toggle(key: string) {
    const updated = { ...notifications, [key]: !notifications[key as keyof typeof notifications] };
    updateMutation.mutate({ notifications: updated });
  }

  function setThreshold(value: number) {
    updateMutation.mutate({ notifications: { ...notifications, severity_threshold: value } });
  }

  if (isLoading) {
    return (
      <div className="flex h-full items-center justify-center">
        <div className="h-5 w-5 animate-spin rounded-full border-2 border-[var(--accent-primary)] border-t-transparent" />
      </div>
    );
  }

  const threshold = (notifications.severity_threshold as number) ?? 50;

  return (
    <div className="h-full overflow-y-auto p-4 space-y-4">
      <span className="text-[10px] font-bold uppercase tracking-widest text-[var(--text-muted)]">Alert Types</span>

      <div className="space-y-2">
        {ALERT_TYPES.map(({ key, label, description, icon }) => {
          const enabled = notifications[key as keyof typeof notifications] ?? true;
          return (
            <button
              key={key}
              type="button"
              onClick={() => toggle(key)}
              className={`flex w-full items-center gap-3 rounded-lg border px-3 py-2.5 text-left transition-all ${
                enabled
                  ? 'border-[var(--accent-primary)]/30 bg-[var(--accent-primary)]/[0.03]'
                  : 'border-[var(--border-primary)] bg-[var(--bg-card)] opacity-60'
              }`}
            >
              <span className="text-base">{icon}</span>
              <div className="flex-1">
                <p className="text-xs font-semibold text-[var(--text-primary)]">{label}</p>
                <p className="text-[10px] text-[var(--text-muted)]">{description}</p>
              </div>
              <div className={`h-5 w-9 rounded-full transition-colors flex items-center px-0.5 ${
                enabled ? 'bg-[var(--accent-primary)]' : 'bg-[var(--bg-subtle)]'
              }`}>
                <div className={`h-4 w-4 rounded-full bg-white transition-transform ${
                  enabled ? 'translate-x-4' : 'translate-x-0'
                }`} />
              </div>
            </button>
          );
        })}
      </div>

      {/* Severity threshold */}
      <div className="pt-2">
        <div className="flex items-center justify-between mb-2">
          <span className="text-[10px] font-bold uppercase tracking-widest text-[var(--text-muted)]">Minimum Severity</span>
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
