'use client';

import { useCallback, useEffect, useState } from 'react';
import { useUpdateConfig } from '@/features/settings/hooks/use-config';
import { useToast } from '@/shared/components/toast-provider';
import { parseNumber } from './config-parse.util';
import { NumberField } from './form-fields';
import { SectionCard } from './section-card';

interface PipelineSectionProps {
  configMap: Map<string, unknown>;
}

export function PipelineSection({ configMap }: PipelineSectionProps) {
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
    /* eslint-disable react-hooks/set-state-in-effect -- intentional: sync local form state when parent config snapshot changes */
    setMinTextLength(parseNumber(configMap.get('pipeline.min_text_length'), 20));
    setCacheTtlDefault(parseNumber(configMap.get('pipeline.cache_ttl_default'), 3600));
    setCacheTtlHigh(parseNumber(configMap.get('pipeline.cache_ttl_high_confidence'), 86400));
    /* eslint-enable react-hooks/set-state-in-effect */
  }, [configMap]);

  const handleSave = useCallback(async () => {
    setSaving(true);
    try {
      await Promise.all([
        updateConfig.mutateAsync({ key: 'pipeline.min_text_length', value: minTextLength }),
        updateConfig.mutateAsync({ key: 'pipeline.cache_ttl_default', value: cacheTtlDefault }),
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
