'use client';

import { NumberField, TextField, Toggle } from './form-fields';
import type { ProviderConfig } from './settings-form.types';

interface ProviderCardProps {
  name: string;
  config: ProviderConfig;
  onChange: (updated: ProviderConfig) => void;
}

export function ProviderCard({ name, config, onChange }: ProviderCardProps) {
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
