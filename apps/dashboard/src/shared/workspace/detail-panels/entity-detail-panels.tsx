/* eslint-disable max-lines -- TODO: sub-project D, ref docs/audits/2026-06-04-monorepo-refactor-gap-audit.md */
'use client';

import { useRouter } from 'next/navigation';
import { DetailPanelWrapper } from '@/shared/workspace/detail-panel-wrapper';
import {
  EntityDetailProvider,
  useEntityDetailContext,
} from '@/features/entities/entity-detail-context';
import { PanelShellBasic as PanelShell } from '@/shared/components/panel-shell';
import { EntityMentionChart } from '@/features/entities/entity-mention-chart';
import { EntityPlatformBreakdown } from '@/features/entities/entity-platform-breakdown';
import { EntityTagCloud } from '@/features/entities/entity-tag-cloud';
import { EntitySentimentOverTime } from '@/features/entities/entity-sentiment-over-time';
import { EntityTypeDistribution } from '@/features/entities/entity-type-distribution';
import { ENTITY_TYPE_COLORS } from '@/features/entities/entity-graph';

import { EntityCoOccurrenceGraph } from '@/features/entities/entity-co-occurrence-graph';

// ---------------------------------------------------------------------------
// Helper
// ---------------------------------------------------------------------------

function withEntityId(Inner: React.FC): React.FC {
  return function WorkspaceEntityPanel() {
    return (
      <DetailPanelWrapper label="Entity ID" placeholder="Paste entity UUID...">
        {(entityId) => (
          <EntityDetailProvider entityId={entityId}>
            <Inner />
          </EntityDetailProvider>
        )}
      </DetailPanelWrapper>
    );
  };
}

// ---------------------------------------------------------------------------
// Inner renderers
// ---------------------------------------------------------------------------

function CoOccurrencesInner() {
  const { coOccurrences, coocLoading } = useEntityDetailContext();
  const router = useRouter();

  if (coocLoading) {
    return (
      <PanelShell>
        {Array.from({ length: 5 }).map((_, i) => (
          <div key={i} className="mb-2 h-10 animate-pulse rounded-lg bg-gray-800/40" />
        ))}
      </PanelShell>
    );
  }

  if (!coOccurrences || coOccurrences.length === 0) {
    return (
      <PanelShell>
        <div className="flex h-32 items-center justify-center text-xs text-content-muted">
          No co-occurring entities found
        </div>
      </PanelShell>
    );
  }

  return (
    <PanelShell className="!p-0">
      <div className="max-h-full overflow-y-auto">
        <div className="divide-y divide-gray-800/40">
          {coOccurrences.map((cooc) => {
            const coocColor = ENTITY_TYPE_COLORS[cooc.entity_type] ?? '#6b7280';
            return (
              <button
                key={cooc.entity_id}
                onClick={() => router.push(`/entities/${encodeURIComponent(cooc.entity_id)}`)}
                className="flex w-full items-center gap-3 px-5 py-3 text-left transition-colors hover:bg-white/[0.04]"
              >
                <span
                  className="inline-block h-2 w-2 shrink-0 rounded-full"
                  style={{ backgroundColor: coocColor }}
                />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-xs font-medium text-content">
                    {cooc.name ?? cooc.entity_name}
                  </p>
                  <span
                    className="text-[10px] font-medium uppercase tracking-wide"
                    style={{ color: coocColor }}
                  >
                    {cooc.entity_type
                      ?.replace(/_/g, ' ')
                      .replace(/\b\w/g, (c) => c.toUpperCase()) ?? 'Unknown'}
                  </span>
                </div>
                <div className="text-right">
                  <span className="font-mono tabular-nums text-xs font-semibold text-amber-400">
                    {cooc.co_occurrence_count.toLocaleString()}
                  </span>
                  <span className="block text-[10px] text-content-muted">co-occurrences</span>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </PanelShell>
  );
}

function GraphInner() {
  const { entityId, entity, coOccurrences } = useEntityDetailContext();

  if (!entity || !coOccurrences || coOccurrences.length === 0) {
    return (
      <PanelShell className="!p-0">
        <div className="flex h-full items-center justify-center text-xs text-content-muted">
          No co-occurrence data to visualize
        </div>
      </PanelShell>
    );
  }

  return (
    <PanelShell className="!p-0">
      <EntityCoOccurrenceGraph
        entityId={entityId}
        entityName={entity.name}
        entityType={entity.entity_type ?? entity.type ?? ''}
        coOccurrences={coOccurrences}
      />
    </PanelShell>
  );
}

function MentionsInner() {
  const { coOccurrences, coocLoading } = useEntityDetailContext();

  if (coocLoading)
    return (
      <PanelShell>
        <div className="h-48 animate-pulse rounded-lg bg-gray-800/40" />
      </PanelShell>
    );
  if (!coOccurrences || coOccurrences.length === 0) {
    return (
      <PanelShell>
        <div className="flex h-32 items-center justify-center text-xs text-content-muted">
          No mention data available
        </div>
      </PanelShell>
    );
  }
  return (
    <PanelShell>
      <EntityMentionChart coOccurrences={coOccurrences} />
    </PanelShell>
  );
}

function TagsInner() {
  const { coOccurrences, coocLoading } = useEntityDetailContext();

  if (coocLoading)
    return (
      <PanelShell>
        <div className="h-32 animate-pulse rounded-lg bg-gray-800/40" />
      </PanelShell>
    );
  if (!coOccurrences || coOccurrences.length === 0) {
    return (
      <PanelShell>
        <div className="flex h-32 items-center justify-center text-xs text-content-muted">
          No tag data available
        </div>
      </PanelShell>
    );
  }
  return (
    <PanelShell>
      <EntityTagCloud coOccurrences={coOccurrences} />
    </PanelShell>
  );
}

function PlatformsInner() {
  const { accounts, accountsLoading } = useEntityDetailContext();

  if (accountsLoading)
    return (
      <PanelShell>
        <div className="h-32 animate-pulse rounded-lg bg-gray-800/40" />
      </PanelShell>
    );
  if (!accounts || accounts.length === 0) {
    return (
      <PanelShell>
        <div className="flex h-32 items-center justify-center text-xs text-content-muted">
          No platform data available
        </div>
      </PanelShell>
    );
  }
  return (
    <PanelShell>
      <EntityPlatformBreakdown accounts={accounts} />
    </PanelShell>
  );
}

function AccountsInner() {
  const { accounts, accountsLoading } = useEntityDetailContext();
  const router = useRouter();

  if (accountsLoading) {
    return (
      <PanelShell>
        {Array.from({ length: 5 }).map((_, i) => (
          <div key={i} className="mb-2 h-10 animate-pulse rounded-lg bg-gray-800/40" />
        ))}
      </PanelShell>
    );
  }

  if (!accounts || accounts.length === 0) {
    return (
      <PanelShell>
        <div className="flex h-32 items-center justify-center text-xs text-content-muted">
          No associated accounts found
        </div>
      </PanelShell>
    );
  }

  return (
    <PanelShell className="!p-0">
      <div className="max-h-full overflow-y-auto">
        <div className="divide-y divide-gray-800/40">
          {accounts.map((acct) => (
            <button
              key={acct.platform_author_id}
              onClick={() =>
                router.push(`/accounts/${encodeURIComponent(acct.platform_author_id)}`)
              }
              className="flex w-full items-center gap-3 px-5 py-3 text-left transition-colors hover:bg-white/[0.04]"
            >
              <span
                className="inline-flex items-center rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-content"
                style={{ backgroundColor: '#6b7280' }}
              >
                {acct.platform}
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate font-mono text-xs text-accent">
                  {acct.pseudonym ?? acct.platform_author_id}
                </p>
              </div>
              <div className="text-right">
                <span className="font-mono tabular-nums text-xs font-semibold text-content">
                  {acct.mention_count.toLocaleString()}
                </span>
                <span className="block text-[10px] text-content-muted">mentions</span>
              </div>
            </button>
          ))}
        </div>
      </div>
    </PanelShell>
  );
}

function SentimentInner() {
  const { entityId, isLoading } = useEntityDetailContext();

  if (isLoading)
    return (
      <PanelShell>
        <div className="h-48 animate-pulse rounded-lg bg-gray-800/40" />
      </PanelShell>
    );
  return (
    <PanelShell>
      <EntitySentimentOverTime entityId={entityId} />
    </PanelShell>
  );
}

function TypeDistributionInner() {
  const { coOccurrences, coocLoading } = useEntityDetailContext();

  if (coocLoading)
    return (
      <PanelShell>
        <div className="h-32 animate-pulse rounded-lg bg-gray-800/40" />
      </PanelShell>
    );
  if (!coOccurrences || coOccurrences.length === 0) {
    return (
      <PanelShell>
        <div className="flex h-32 items-center justify-center text-xs text-content-muted">
          No co-occurrence data for type distribution
        </div>
      </PanelShell>
    );
  }
  return (
    <PanelShell>
      <EntityTypeDistribution coOccurrences={coOccurrences} />
    </PanelShell>
  );
}

// ---------------------------------------------------------------------------
// Exported workspace panel components
// ---------------------------------------------------------------------------

export const workspaceEntityDetailPanels: Record<string, React.FC> = {
  'entity-cooccurrences': withEntityId(CoOccurrencesInner),
  'entity-graph': withEntityId(GraphInner),
  'entity-mentions': withEntityId(MentionsInner),
  'entity-tags': withEntityId(TagsInner),
  'entity-platforms': withEntityId(PlatformsInner),
  'entity-accounts': withEntityId(AccountsInner),
  'entity-sentiment': withEntityId(SentimentInner),
  'entity-type-distribution': withEntityId(TypeDistributionInner),
};
