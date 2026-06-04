'use client';

const KEY_CONFIGS = [
  { key: 'api_keys.anthropic', label: 'Anthropic (Claude)' },
  { key: 'api_keys.openai', label: 'OpenAI' },
];

function maskKey(raw: unknown): string | null {
  if (!raw || typeof raw !== 'string' || raw.length < 8) return null;
  return `${raw.slice(0, 7)}...${raw.slice(-5)}`;
}

interface ApiKeysSectionProps {
  configMap: Map<string, unknown>;
}

export function ApiKeysSection({ configMap }: ApiKeysSectionProps) {
  return (
    <div className="rounded-xl bg-white/[0.02] p-6">
      <div className="mb-5">
        <h2 className="text-xs font-semibold text-content">API Keys</h2>
        <p className="mt-0.5 text-xs text-content-muted">
          Configured API keys for external service providers
        </p>
      </div>
      <div className="space-y-2">
        {KEY_CONFIGS.map(({ key, label }) => {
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
