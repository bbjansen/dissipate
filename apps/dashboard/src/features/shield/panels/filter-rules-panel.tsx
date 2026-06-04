/* eslint-disable max-lines, react-hooks/purity -- TODO: sub-project D, ref docs/audits/2026-06-04-monorepo-refactor-gap-audit.md */
'use client';

import { useState } from 'react';
import { useShieldRpc, useShieldMutation } from '../hooks/use-shield-rpc';

interface FilterRule {
  id: string;
  type: string;
  operator: string;
  value: string;
  action: 'flag' | 'hide' | 'allow';
  enabled: boolean;
}

interface Settings {
  tier: number;
  filters: FilterRule[];
  notifications: Record<string, unknown>;
}

const PRESET_RULES: Omit<FilterRule, 'id'>[] = [
  // -- Bot & coordination detection --
  { type: 'automation_score', operator: '>', value: '0.7', action: 'flag', enabled: true },
  { type: 'coordination_score', operator: '>', value: '0.6', action: 'flag', enabled: true },
  { type: 'coordinated', operator: '=', value: 'true', action: 'flag', enabled: true },
  { type: 'source', operator: 'contains', value: 'api', action: 'flag', enabled: true },
  { type: 'source', operator: 'contains', value: 'bot', action: 'hide', enabled: false },

  // -- Account reputation --
  { type: 'account_age', operator: '<', value: '7', action: 'flag', enabled: true },
  { type: 'followers', operator: '<', value: '5', action: 'flag', enabled: false },
  { type: 'follower_ratio', operator: '<', value: '0.01', action: 'flag', enabled: false },

  // -- Scam & spam content --
  { type: 'text', operator: 'contains', value: '*airdrop*', action: 'hide', enabled: false },
  { type: 'text', operator: 'contains', value: '*giveaway*', action: 'hide', enabled: false },
  { type: 'text', operator: 'contains', value: '*claim your*', action: 'hide', enabled: false },
  { type: 'text', operator: 'contains', value: '*act fast*', action: 'hide', enabled: false },
  { type: 'text', operator: 'contains', value: '*send me*DM*', action: 'hide', enabled: false },
  { type: 'text', operator: 'contains', value: '*limited time*', action: 'hide', enabled: false },

  // -- Content type filters --
  { type: 'has_links', operator: '=', value: 'true', action: 'flag', enabled: false },
  { type: 'sensitive', operator: '=', value: 'true', action: 'flag', enabled: false },
  { type: 'content_type', operator: '=', value: 'repost', action: 'hide', enabled: false },

  // -- Hashtag filters --
  { type: 'hashtag', operator: 'contains', value: 'ad', action: 'flag', enabled: false },
  { type: 'hashtag', operator: 'contains', value: 'sponsored', action: 'flag', enabled: false },

  // -- Geo filters --
  { type: 'location', operator: 'contains', value: '', action: 'flag', enabled: false },

  // -- Engagement filters --
  { type: 'views', operator: '<', value: '10', action: 'hide', enabled: false },
  { type: 'engagement', operator: '<', value: '0', action: 'hide', enabled: false },

  // -- Language --
  { type: 'language', operator: '=', value: '', action: 'hide', enabled: false },
];

const ACTION_STYLES = {
  flag: 'bg-amber-500/20 text-amber-400',
  hide: 'bg-red-500/20 text-red-400',
  allow: 'bg-emerald-500/20 text-emerald-400',
};

export function FilterRulesPanel() {
  const { data: settings, isLoading, error } = useShieldRpc<Settings>('getSettings');
  const updateMutation = useShieldMutation('updateSettings');
  const [showPresets, setShowPresets] = useState(false);

  const rules = settings?.filters ?? [];

  function toggleRule(id: string) {
    const updated = rules.map((r) => (r.id === id ? { ...r, enabled: !r.enabled } : r));
    updateMutation.mutate({ filters: updated });
  }

  function removeRule(id: string) {
    const updated = rules.filter((r) => r.id !== id);
    updateMutation.mutate({ filters: updated });
  }

  function addPreset(preset: Omit<FilterRule, 'id'>) {
    const newRule: FilterRule = { ...preset, id: `rule-${Date.now()}` };
    updateMutation.mutate({ filters: [...rules, newRule] });
    setShowPresets(false);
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
          Failed to load filter rules
        </p>
        <p className="text-[10px] text-[var(--text-muted)] text-center">{error.message}</p>
      </div>
    );
  }

  return (
    <div className="h-full overflow-y-auto p-4 space-y-3">
      {/* Header */}
      <div className="flex items-center justify-between">
        <span className="text-[10px] font-bold uppercase tracking-widest text-[var(--text-muted)]">
          {rules.length} {rules.length === 1 ? 'rule' : 'rules'}
        </span>
        <button
          type="button"
          onClick={() => setShowPresets(!showPresets)}
          className="text-[10px] font-semibold text-[var(--accent-primary)] hover:underline"
        >
          + Add Rule
        </button>
      </div>

      {/* Preset selector */}
      {showPresets && (
        <div className="rounded-lg border border-[var(--border-primary)] bg-[var(--bg-subtle)] p-3 space-y-2">
          <span className="text-[10px] text-[var(--text-muted)]">CIB detection presets:</span>
          {PRESET_RULES.map((p, i) => (
            <button
              key={i}
              type="button"
              onClick={() => addPreset(p)}
              className="flex w-full items-center gap-2 rounded px-2 py-1.5 text-xs text-[var(--text-secondary)] hover:bg-[var(--bg-card-hover)] transition-colors text-left"
            >
              <span
                className={`rounded px-1.5 py-0.5 text-[9px] font-bold uppercase ${ACTION_STYLES[p.action]}`}
              >
                {p.action}
              </span>
              <span className="truncate">
                {p.type} {p.operator} {p.value}
              </span>
            </button>
          ))}
        </div>
      )}

      {/* Rules list */}
      <div className="space-y-1.5">
        {rules.map((rule) => (
          <div
            key={rule.id}
            className={`flex items-center gap-2 rounded-lg border px-3 py-2 transition-all ${
              rule.enabled
                ? 'border-[var(--border-primary)] bg-[var(--bg-card)]'
                : 'border-transparent bg-[var(--bg-subtle)] opacity-50'
            }`}
          >
            <button
              type="button"
              onClick={() => toggleRule(rule.id)}
              className={`h-4 w-4 rounded border shrink-0 flex items-center justify-center transition-colors ${
                rule.enabled
                  ? 'border-[var(--accent-primary)] bg-[var(--accent-primary)]'
                  : 'border-[var(--border-primary)]'
              }`}
            >
              {rule.enabled && (
                <svg
                  className="h-2.5 w-2.5 text-white"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                  strokeWidth={3}
                >
                  <path strokeLinecap="round" strokeLinejoin="round" d="M4.5 12.75l6 6 9-13.5" />
                </svg>
              )}
            </button>
            <span
              className={`rounded px-1.5 py-0.5 text-[9px] font-bold uppercase shrink-0 ${ACTION_STYLES[rule.action]}`}
            >
              {rule.action}
            </span>
            <span className="text-xs text-[var(--text-secondary)] flex-1 truncate">
              {rule.type} {rule.operator} {rule.value}
            </span>
            <button
              type="button"
              onClick={() => removeRule(rule.id)}
              className="text-[var(--text-muted)] hover:text-[var(--accent-danger)] transition-colors shrink-0"
            >
              <svg
                className="h-3.5 w-3.5"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
                strokeWidth={2}
              >
                <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>
        ))}
      </div>

      {rules.length === 0 && !showPresets && (
        <div className="text-center py-8">
          <svg
            className="h-8 w-8 mx-auto text-[var(--text-muted)] mb-2"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
            strokeWidth={1.5}
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M12 3c2.755 0 5.455.232 8.083.678.533.09.917.556.917 1.096v1.044a2.25 2.25 0 0 1-.659 1.591l-5.432 5.432a2.25 2.25 0 0 0-.659 1.591v2.927a2.25 2.25 0 0 1-1.244 2.013L9.75 21v-6.568a2.25 2.25 0 0 0-.659-1.591L3.659 7.409A2.25 2.25 0 0 1 3 5.818V4.774c0-.54.384-1.006.917-1.096A48.32 48.32 0 0 1 12 3Z"
            />
          </svg>
          <p className="text-xs text-[var(--text-muted)]">No filter rules configured</p>
          <p className="text-[10px] text-[var(--text-muted)] mt-1 max-w-[200px] mx-auto">
            Add rules to automatically flag or hide coordinated inauthentic behavior
          </p>
          <button
            type="button"
            onClick={() => setShowPresets(true)}
            className="mt-3 text-[10px] font-semibold text-[var(--accent-primary)] hover:underline"
          >
            Add your first rule
          </button>
        </div>
      )}
    </div>
  );
}
