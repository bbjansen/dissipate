'use client';

import { useCallback, useEffect, useState } from 'react';
import { useUpdateConfig } from '@/features/settings/hooks/use-config';
import { useToast } from '@/shared/components/toast-provider';
import { parseJsonValue, parseNumber } from './config-parse.util';
import { NumberField } from './form-fields';
import { ProviderCard } from './provider-card';
import { SectionCard } from './section-card';
import type { ProviderConfig, ProvidersMap, RateLimits } from './settings-form.types';

const DEFAULT_PROVIDER: ProviderConfig = {
  enabled: false,
  priority: 1,
  triage_model: '',
  full_model: '',
};

const DEFAULT_PROVIDERS: ProvidersMap = {
  claude: { ...DEFAULT_PROVIDER },
  openai: { ...DEFAULT_PROVIDER },
};

const DEFAULT_RATE_LIMITS: RateLimits = {
  max_concurrent: 5,
  max_rpm: 60,
  batch_size: 10,
  batch_timeout_s: 30,
};

interface LlmProvidersSectionProps {
  configMap: Map<string, unknown>;
}

export function LlmProvidersSection({ configMap }: LlmProvidersSectionProps) {
  const { toast } = useToast();
  const updateConfig = useUpdateConfig();

  const [providers, setProviders] = useState<ProvidersMap>(
    parseJsonValue(configMap.get('llm.providers'), DEFAULT_PROVIDERS)
  );
  const [rateLimits, setRateLimits] = useState<RateLimits>(
    parseJsonValue(configMap.get('llm.rate_limits'), DEFAULT_RATE_LIMITS)
  );
  const [triageSlots, setTriageSlots] = useState(parseNumber(configMap.get('llm.triage_slots'), 2));
  const [fullSlots, setFullSlots] = useState(parseNumber(configMap.get('llm.full_slots'), 2));
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    /* eslint-disable react-hooks/set-state-in-effect -- intentional: sync local form state when parent config snapshot changes */
    setProviders(parseJsonValue(configMap.get('llm.providers'), DEFAULT_PROVIDERS));
    setRateLimits(parseJsonValue(configMap.get('llm.rate_limits'), DEFAULT_RATE_LIMITS));
    setTriageSlots(parseNumber(configMap.get('llm.triage_slots'), 2));
    setFullSlots(parseNumber(configMap.get('llm.full_slots'), 2));
    /* eslint-enable react-hooks/set-state-in-effect */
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
