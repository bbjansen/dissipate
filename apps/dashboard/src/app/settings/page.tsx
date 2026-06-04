/* eslint-disable max-lines, react-hooks/set-state-in-effect -- TODO: sub-project D, ref docs/audits/2026-06-04-monorepo-refactor-gap-audit.md */
'use client';

import { useState, useEffect, useCallback } from 'react';
import { useConfigList, useUpdateConfig } from '@/features/settings/hooks/use-config';
import { useOverviewStats } from '@/features/home/hooks/use-stats';
import { useToast } from '@/shared/components/toast-provider';
import { LoadingSkeleton } from '@/shared/components/loading-skeleton';
import { PageHeader } from '@/shared/components/page-header';

/* ---------- Type definitions ---------- */

interface ProviderConfig {
  enabled: boolean;
  priority: number;
  triage_model: string;
  full_model: string;
}

interface ProvidersMap {
  claude: ProviderConfig;
  openai: ProviderConfig;
}

interface RateLimits {
  max_concurrent: number;
  max_rpm: number;
  batch_size: number;
  batch_timeout_s: number;
}

/* ---------- Helpers ---------- */

function parseJsonValue<T>(raw: unknown, fallback: T): T {
  if (raw === null || raw === undefined) return fallback;
  if (typeof raw === 'object') return raw as T;
  if (typeof raw === 'string') {
    try {
      return JSON.parse(raw) as T;
    } catch {
      return fallback;
    }
  }
  return fallback;
}

function parseNumber(raw: unknown, fallback: number): number {
  if (typeof raw === 'number') return raw;
  if (typeof raw === 'string') {
    const n = Number(raw);
    return Number.isFinite(n) ? n : fallback;
  }
  return fallback;
}

function parseBool(raw: unknown, fallback: boolean): boolean {
  if (typeof raw === 'boolean') return raw;
  if (raw === 'true') return true;
  if (raw === 'false') return false;
  return fallback;
}

/* ---------- Reusable UI atoms ---------- */

function SectionCard({
  title,
  description,
  children,
  saving,
  onSave,
}: {
  title: string;
  description: string;
  children: React.ReactNode;
  saving: boolean;
  onSave: () => void;
}) {
  return (
    <div className="rounded-xl bg-white/[0.02] p-6">
      <div className="mb-5 flex items-center justify-between">
        <div>
          <h2 className="text-xs font-semibold text-content">{title}</h2>
          <p className="mt-0.5 text-xs text-content-muted">{description}</p>
        </div>
        <button
          onClick={onSave}
          disabled={saving}
          className="flex items-center gap-1.5 text-xs bg-cyan-600/80 hover:bg-cyan-500/80 text-content rounded-lg px-3 py-1.5 transition-colors disabled:cursor-not-allowed disabled:opacity-50"
        >
          {saving ? (
            <svg className="h-3.5 w-3.5 animate-spin" fill="none" viewBox="0 0 24 24">
              <circle
                className="opacity-25"
                cx="12"
                cy="12"
                r="10"
                stroke="currentColor"
                strokeWidth="4"
              />
              <path
                className="opacity-75"
                fill="currentColor"
                d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"
              />
            </svg>
          ) : (
            <svg
              className="h-3.5 w-3.5"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth={2}
            >
              <path strokeLinecap="round" strokeLinejoin="round" d="M4.5 12.75l6 6 9-13.5" />
            </svg>
          )}
          {saving ? 'Saving...' : 'Save'}
        </button>
      </div>
      <div className="space-y-4">{children}</div>
    </div>
  );
}

function Toggle({
  label,
  checked,
  onChange,
}: {
  label: string;
  checked: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <label className="flex cursor-pointer items-center justify-between">
      <span className="text-xs text-content">{label}</span>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className={`relative inline-flex h-6 w-11 shrink-0 rounded-full border-2 border-transparent transition-colors duration-200 ${
          checked ? 'bg-cyan-500' : 'bg-gray-700'
        }`}
      >
        <span
          className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow ring-0 transition-transform duration-200 ${
            checked ? 'translate-x-5' : 'translate-x-0'
          }`}
        />
      </button>
    </label>
  );
}

function NumberField({
  label,
  value,
  onChange,
  min,
  max,
  step,
}: {
  label: string;
  value: number;
  onChange: (v: number) => void;
  min?: number;
  max?: number;
  step?: number;
}) {
  return (
    <label className="flex items-center justify-between gap-4">
      <span className="text-xs text-content">{label}</span>
      <input
        type="number"
        value={value}
        min={min}
        max={max}
        step={step}
        onChange={(e) => onChange(Number(e.target.value))}
        className="w-28 rounded-lg border border-border bg-gray-800 px-3 py-1.5 text-right text-xs font-mono tabular-nums text-content outline-none transition-colors focus:border-cyan-500/50 focus:ring-1 focus:ring-cyan-500/25"
      />
    </label>
  );
}

function TextField({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
}) {
  return (
    <label className="flex items-center justify-between gap-4">
      <span className="shrink-0 text-xs text-content">{label}</span>
      <input
        type="text"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="w-64 rounded-lg border border-border bg-gray-800 px-3 py-1.5 text-xs text-content outline-none transition-colors focus:border-cyan-500/50 focus:ring-1 focus:ring-cyan-500/25"
      />
    </label>
  );
}

function SelectField({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  options: { value: string; label: string }[];
}) {
  return (
    <label className="flex items-center justify-between gap-4">
      <span className="text-xs text-content">{label}</span>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="w-28 rounded-lg border border-border bg-gray-800 px-3 py-1.5 text-xs text-content outline-none transition-colors focus:border-cyan-500/50 focus:ring-1 focus:ring-cyan-500/25"
      >
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </label>
  );
}

/* ---------- Provider card (within LLM section) ---------- */

function ProviderCard({
  name,
  config,
  onChange,
}: {
  name: string;
  config: ProviderConfig;
  onChange: (updated: ProviderConfig) => void;
}) {
  const displayName = name.charAt(0).toUpperCase() + name.slice(1);

  return (
    <div className="rounded-lg border border-border/60 bg-gray-800/40 p-4 space-y-3">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <div
            className={`h-2 w-2 rounded-full ${config.enabled ? 'bg-green-400' : 'bg-gray-600'}`}
          />
          <span className="text-xs font-medium text-content">{displayName}</span>
        </div>
        <Toggle
          label=""
          checked={config.enabled}
          onChange={(v) => onChange({ ...config, enabled: v })}
        />
      </div>

      <NumberField
        label="Priority"
        value={config.priority}
        onChange={(v) => onChange({ ...config, priority: v })}
        min={1}
        max={10}
      />
      <TextField
        label="Triage model"
        value={config.triage_model}
        onChange={(v) => onChange({ ...config, triage_model: v })}
      />
      <TextField
        label="Full model"
        value={config.full_model}
        onChange={(v) => onChange({ ...config, full_model: v })}
      />
    </div>
  );
}

/* ---------- Section: LLM Providers ---------- */

function LlmProvidersSection({ configMap }: { configMap: Map<string, unknown> }) {
  const { toast } = useToast();
  const updateConfig = useUpdateConfig();

  const defaultProvider: ProviderConfig = {
    enabled: false,
    priority: 1,
    triage_model: '',
    full_model: '',
  };

  const defaultProviders: ProvidersMap = {
    claude: { ...defaultProvider },
    openai: { ...defaultProvider },
  };

  const defaultRateLimits: RateLimits = {
    max_concurrent: 5,
    max_rpm: 60,
    batch_size: 10,
    batch_timeout_s: 30,
  };

  const [providers, setProviders] = useState<ProvidersMap>(
    parseJsonValue(configMap.get('llm.providers'), defaultProviders)
  );
  const [rateLimits, setRateLimits] = useState<RateLimits>(
    parseJsonValue(configMap.get('llm.rate_limits'), defaultRateLimits)
  );
  const [triageSlots, setTriageSlots] = useState(parseNumber(configMap.get('llm.triage_slots'), 2));
  const [fullSlots, setFullSlots] = useState(parseNumber(configMap.get('llm.full_slots'), 2));
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setProviders(parseJsonValue(configMap.get('llm.providers'), defaultProviders));
    setRateLimits(parseJsonValue(configMap.get('llm.rate_limits'), defaultRateLimits));
    setTriageSlots(parseNumber(configMap.get('llm.triage_slots'), 2));
    setFullSlots(parseNumber(configMap.get('llm.full_slots'), 2));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [configMap]);

  const handleSave = useCallback(async () => {
    setSaving(true);
    try {
      await Promise.all([
        updateConfig.mutateAsync({ key: 'llm.providers', value: providers }),
        updateConfig.mutateAsync({ key: 'llm.rate_limits', value: rateLimits }),
        updateConfig.mutateAsync({ key: 'llm.triage_slots', value: triageSlots }),
        updateConfig.mutateAsync({ key: 'llm.full_slots', value: fullSlots }),
      ]);
      toast('LLM configuration saved', 'success');
    } catch {
      toast('Failed to save LLM configuration', 'error');
    } finally {
      setSaving(false);
    }
  }, [providers, rateLimits, triageSlots, fullSlots, updateConfig, toast]);

  return (
    <SectionCard
      title="LLM Providers"
      description="Configure AI model providers, priority, and rate limits"
      saving={saving}
      onSave={handleSave}
    >
      {/* Provider cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {(Object.keys(providers) as Array<keyof ProvidersMap>).map((name) => (
          <ProviderCard
            key={name}
            name={name}
            config={providers[name]}
            onChange={(updated) => setProviders((prev) => ({ ...prev, [name]: updated }))}
          />
        ))}
      </div>

      {/* Rate limits */}
      <div className="border-t border-border pt-4">
        <h3 className="mb-3 text-xs font-semibold uppercase tracking-widest text-content-muted">
          Rate Limits
        </h3>
        <div className="grid gap-3 sm:grid-cols-2">
          <NumberField
            label="Max concurrent"
            value={rateLimits.max_concurrent}
            onChange={(v) => setRateLimits((prev) => ({ ...prev, max_concurrent: v }))}
            min={1}
          />
          <NumberField
            label="Max RPM"
            value={rateLimits.max_rpm}
            onChange={(v) => setRateLimits((prev) => ({ ...prev, max_rpm: v }))}
            min={1}
          />
          <NumberField
            label="Batch size"
            value={rateLimits.batch_size}
            onChange={(v) => setRateLimits((prev) => ({ ...prev, batch_size: v }))}
            min={1}
          />
          <NumberField
            label="Batch timeout (s)"
            value={rateLimits.batch_timeout_s}
            onChange={(v) => setRateLimits((prev) => ({ ...prev, batch_timeout_s: v }))}
            min={1}
          />
        </div>
      </div>

      {/* Slot allocation */}
      <div className="border-t border-border pt-4">
        <h3 className="mb-3 text-xs font-semibold uppercase tracking-widest text-content-muted">
          Slot Allocation
        </h3>
        <div className="grid gap-3 sm:grid-cols-2">
          <NumberField label="Triage slots" value={triageSlots} onChange={setTriageSlots} min={0} />
          <NumberField
            label="Full analysis slots"
            value={fullSlots}
            onChange={setFullSlots}
            min={0}
          />
        </div>
      </div>
    </SectionCard>
  );
}

/* ---------- Section: Pipeline ---------- */

function PipelineSection({ configMap }: { configMap: Map<string, unknown> }) {
  const { toast } = useToast();
  const updateConfig = useUpdateConfig();

  const [minTextLength, setMinTextLength] = useState(
    parseNumber(configMap.get('pipeline.min_text_length'), 20)
  );
  const [cacheTtlDefault, setCacheTtlDefault] = useState(
    parseNumber(configMap.get('pipeline.cache_ttl_default'), 3600)
  );
  const [cacheTtlHigh, setCacheTtlHigh] = useState(
    parseNumber(configMap.get('pipeline.cache_ttl_high_confidence'), 86400)
  );
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setMinTextLength(parseNumber(configMap.get('pipeline.min_text_length'), 20));
    setCacheTtlDefault(parseNumber(configMap.get('pipeline.cache_ttl_default'), 3600));
    setCacheTtlHigh(parseNumber(configMap.get('pipeline.cache_ttl_high_confidence'), 86400));
  }, [configMap]);

  const handleSave = useCallback(async () => {
    setSaving(true);
    try {
      await Promise.all([
        updateConfig.mutateAsync({
          key: 'pipeline.min_text_length',
          value: minTextLength,
        }),
        updateConfig.mutateAsync({
          key: 'pipeline.cache_ttl_default',
          value: cacheTtlDefault,
        }),
        updateConfig.mutateAsync({
          key: 'pipeline.cache_ttl_high_confidence',
          value: cacheTtlHigh,
        }),
      ]);
      toast('Pipeline configuration saved', 'success');
    } catch {
      toast('Failed to save pipeline configuration', 'error');
    } finally {
      setSaving(false);
    }
  }, [minTextLength, cacheTtlDefault, cacheTtlHigh, updateConfig, toast]);

  return (
    <SectionCard
      title="Pipeline"
      description="Adjust text processing thresholds and caching behavior"
      saving={saving}
      onSave={handleSave}
    >
      <NumberField
        label="Minimum text length"
        value={minTextLength}
        onChange={setMinTextLength}
        min={1}
      />
      <NumberField
        label="Cache TTL default (seconds)"
        value={cacheTtlDefault}
        onChange={setCacheTtlDefault}
        min={0}
        step={60}
      />
      <NumberField
        label="Cache TTL high confidence (seconds)"
        value={cacheTtlHigh}
        onChange={setCacheTtlHigh}
        min={0}
        step={60}
      />
    </SectionCard>
  );
}

/* ---------- Section: Privacy ---------- */

function PrivacySection({ configMap }: { configMap: Map<string, unknown> }) {
  const { toast } = useToast();
  const updateConfig = useUpdateConfig();

  const [persistText, setPersistText] = useState(
    parseBool(configMap.get('privacy.persist_text'), false)
  );
  const [defaultTier, setDefaultTier] = useState(
    String(parseNumber(configMap.get('privacy.default_tier'), 1))
  );
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setPersistText(parseBool(configMap.get('privacy.persist_text'), false));
    setDefaultTier(String(parseNumber(configMap.get('privacy.default_tier'), 1)));
  }, [configMap]);

  const handleSave = useCallback(async () => {
    setSaving(true);
    try {
      await Promise.all([
        updateConfig.mutateAsync({
          key: 'privacy.persist_text',
          value: persistText,
        }),
        updateConfig.mutateAsync({
          key: 'privacy.default_tier',
          value: Number(defaultTier),
        }),
      ]);
      toast('Privacy settings saved', 'success');
    } catch {
      toast('Failed to save privacy settings', 'error');
    } finally {
      setSaving(false);
    }
  }, [persistText, defaultTier, updateConfig, toast]);

  return (
    <SectionCard
      title="Privacy"
      description="Control data retention and privacy tier defaults"
      saving={saving}
      onSave={handleSave}
    >
      <Toggle label="Persist raw text" checked={persistText} onChange={setPersistText} />
      <SelectField
        label="Default privacy tier"
        value={defaultTier}
        onChange={setDefaultTier}
        options={[
          { value: '1', label: 'Tier 1' },
          { value: '2', label: 'Tier 2' },
          { value: '3', label: 'Tier 3' },
        ]}
      />
    </SectionCard>
  );
}

/* ---------- Section: System Status ---------- */

function SystemStatusSection({ configMap }: { configMap: Map<string, unknown> }) {
  const { data: stats, isLoading: statsLoading } = useOverviewStats();

  const defaultProviders: ProvidersMap = {
    claude: { enabled: false, priority: 1, triage_model: '', full_model: '' },
    openai: { enabled: false, priority: 1, triage_model: '', full_model: '' },
  };

  const providers = parseJsonValue(configMap.get('llm.providers'), defaultProviders);

  const enrichmentRate = stats
    ? stats.observations > 0
      ? `${(((stats.entities ?? 0) / stats.observations) * 100).toFixed(1)}%`
      : '0%'
    : null;

  return (
    <div className="rounded-xl bg-white/[0.02] p-6">
      <div className="mb-5">
        <h2 className="text-xs font-semibold text-content">System Status</h2>
        <p className="mt-0.5 text-xs text-content-muted">
          Live overview of proxy connections, enrichment pipeline, and database
        </p>
      </div>

      {/* Provider connection status */}
      <div className="mb-4">
        <h3 className="mb-3 text-xs font-semibold uppercase tracking-widest text-content-muted">
          LLM Provider Connections
        </h3>
        <div className="flex flex-wrap gap-3">
          {(Object.keys(providers) as Array<keyof ProvidersMap>).map((name) => {
            const p = providers[name];
            const displayName = name.charAt(0).toUpperCase() + name.slice(1);
            return (
              <div
                key={name}
                className="flex items-center gap-2 rounded-lg border border-border/60 bg-gray-800/40 px-3 py-2"
              >
                <div
                  className={`h-2 w-2 rounded-full ${p.enabled ? 'bg-green-400 shadow-[0_0_6px_rgba(74,222,128,0.4)]' : 'bg-gray-600'}`}
                />
                <span className="text-xs text-content">{displayName}</span>
                <span
                  className={`text-[10px] uppercase tracking-wider ${p.enabled ? 'text-green-400' : 'text-content-muted'}`}
                >
                  {p.enabled ? 'Connected' : 'Disabled'}
                </span>
              </div>
            );
          })}
        </div>
      </div>

      {/* Stats grid */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-lg border border-border/60 bg-gray-800/40 px-4 py-3">
          <span className="text-[10px] uppercase tracking-widest text-content-muted">
            Enrichment Rate
          </span>
          <div className="mt-1 font-mono text-xs tabular-nums text-content">
            {statsLoading ? '...' : enrichmentRate}
          </div>
        </div>
        <div className="rounded-lg border border-border/60 bg-gray-800/40 px-4 py-3">
          <span className="text-[10px] uppercase tracking-widest text-content-muted">
            Observations
          </span>
          <div className="mt-1 font-mono text-xs tabular-nums text-content">
            {statsLoading ? '...' : (stats?.observations.toLocaleString() ?? '--')}
          </div>
        </div>
        <div className="rounded-lg border border-border/60 bg-gray-800/40 px-4 py-3">
          <span className="text-[10px] uppercase tracking-widest text-content-muted">Entities</span>
          <div className="mt-1 font-mono text-xs tabular-nums text-content">
            {statsLoading ? '...' : (stats?.entities ?? 0).toLocaleString()}
          </div>
        </div>
        <div className="rounded-lg border border-border/60 bg-gray-800/40 px-4 py-3">
          <span className="text-[10px] uppercase tracking-widest text-content-muted">
            Open Campaigns
          </span>
          <div className="mt-1 font-mono text-xs tabular-nums text-content">
            {statsLoading ? '...' : (stats?.open_campaigns.toLocaleString() ?? '--')}
          </div>
        </div>
      </div>
    </div>
  );
}

/* ---------- Section: API Keys ---------- */

function ApiKeysSection({ configMap }: { configMap: Map<string, unknown> }) {
  const keyConfigs = [
    { key: 'api_keys.anthropic', label: 'Anthropic (Claude)' },
    { key: 'api_keys.openai', label: 'OpenAI' },
  ];

  function maskKey(raw: unknown): string | null {
    if (!raw || typeof raw !== 'string' || raw.length < 8) return null;
    return `${raw.slice(0, 7)}...${raw.slice(-5)}`;
  }

  return (
    <div className="rounded-xl bg-white/[0.02] p-6">
      <div className="mb-5">
        <h2 className="text-xs font-semibold text-content">API Keys</h2>
        <p className="mt-0.5 text-xs text-content-muted">
          Configured API keys for external service providers
        </p>
      </div>
      <div className="space-y-2">
        {keyConfigs.map(({ key, label }) => {
          const masked = maskKey(configMap.get(key));
          const configured = masked !== null;
          return (
            <div
              key={key}
              className="flex items-center justify-between rounded-lg border border-border/60 bg-gray-800/40 px-4 py-2.5"
            >
              <div className="flex items-center gap-2">
                <div
                  className={`h-2 w-2 rounded-full ${configured ? 'bg-green-400 shadow-[0_0_6px_rgba(74,222,128,0.4)]' : 'bg-gray-600'}`}
                />
                <span className="text-xs text-content">{label}</span>
              </div>
              <span className="font-mono text-xs text-content-secondary">
                {configured ? masked : 'Not configured'}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

/* ---------- Main page ---------- */

export default function SettingsPage() {
  const { data: configs, isLoading, isError, refetch } = useConfigList();

  const configMap = new Map<string, unknown>();
  if (configs) {
    for (const row of configs) {
      configMap.set(row.key, row.value);
    }
  }

  if (isError) {
    return (
      <div className="flex min-h-[400px] items-center justify-center p-6">
        <div className="text-center">
          <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-red-900/30">
            <svg
              className="h-6 w-6 text-red-400"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth={2}
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-2.5L13.732 4c-.77-.833-1.964-.833-2.732 0L4.082 16.5c-.77.833.192 2.5 1.732 2.5z"
              />
            </svg>
          </div>
          <p className="text-xs text-red-400">Failed to load configuration.</p>
          <button
            onClick={() => refetch()}
            className="mt-3 rounded-lg border border-border bg-gray-800 px-4 py-2 text-xs text-content transition-colors hover:border-gray-600 hover:bg-gray-700"
          >
            Retry
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col min-h-screen">
      <PageHeader
        title="Settings"
        subtitle="Manage system configuration, model providers, and privacy controls"
      />

      <div className="space-y-6 p-6">
        {isLoading ? (
          <LoadingSkeleton count={3} className="h-48" />
        ) : (
          <>
            <SystemStatusSection configMap={configMap} />
            <ApiKeysSection configMap={configMap} />
            <LlmProvidersSection configMap={configMap} />
            <PipelineSection configMap={configMap} />
            <PrivacySection configMap={configMap} />
          </>
        )}
      </div>
    </div>
  );
}
