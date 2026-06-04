'use client';

import { useOverviewStats } from '@/features/home/hooks/use-stats';
import { parseJsonValue } from './config-parse.util';
import type { ProvidersMap } from './settings-form.types';

const DEFAULT_PROVIDERS: ProvidersMap = {
  claude: { enabled: false, priority: 1, triage_model: '', full_model: '' },
  openai: { enabled: false, priority: 1, triage_model: '', full_model: '' },
};

interface SystemStatusSectionProps {
  configMap: Map<string, unknown>;
}

export function SystemStatusSection({ configMap }: SystemStatusSectionProps) {
  const { data: stats, isLoading: statsLoading } = useOverviewStats();
  const providers = parseJsonValue(configMap.get('llm.providers'), DEFAULT_PROVIDERS);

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
