'use client';

import { useCallback, useEffect, useState } from 'react';
import { useUpdateConfig } from '@/features/settings/hooks/use-config';
import { useToast } from '@/shared/components/toast-provider';
import { parseBool, parseNumber } from './config-parse.util';
import { SelectField, Toggle } from './form-fields';
import { SectionCard } from './section-card';

interface PrivacySectionProps {
  configMap: Map<string, unknown>;
}

export function PrivacySection({ configMap }: PrivacySectionProps) {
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
    /* eslint-disable react-hooks/set-state-in-effect -- intentional: sync local form state when parent config snapshot changes */
    setPersistText(parseBool(configMap.get('privacy.persist_text'), false));
    setDefaultTier(String(parseNumber(configMap.get('privacy.default_tier'), 1)));
    /* eslint-enable react-hooks/set-state-in-effect */
  }, [configMap]);

  const handleSave = useCallback(async () => {
    setSaving(true);
    try {
      await Promise.all([
        updateConfig.mutateAsync({ key: 'privacy.persist_text', value: persistText }),
        updateConfig.mutateAsync({ key: 'privacy.default_tier', value: Number(defaultTier) }),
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
