'use client';

import {
  RadarChart,
  PolarGrid,
  PolarAngleAxis,
  Radar,
  ResponsiveContainer,
  Tooltip,
} from 'recharts';
import type { CampaignDto, SignalFlag } from './campaign.types';

interface Props {
  campaign: CampaignDto;
}

interface Tactic {
  id: string;
  name: string;
  matchKeys: string[];
  label: string;
}

const TACTICS: Tactic[] = [
  {
    id: 'personas',
    name: 'Develop Personas',
    matchKeys: ['identity_match', 'co_account_creation'],
    label: 'Personas',
  },
  {
    id: 'content',
    name: 'Content Creation',
    matchKeys: ['co_posts_text', 'co_text_paraphrase', 'co_hashtag_variant', 'co_link'],
    label: 'Content',
  },
  {
    id: 'amplification',
    name: 'Amplification',
    matchKeys: ['co_timing', 'temporal_co_action', 'co_tweet', 'co_reply', 'burst'],
    label: 'Amplification',
  },
  {
    id: 'targeting',
    name: 'Targeting',
    matchKeys: ['co_reply', 'co_mention', 'co_replies_target'],
    label: 'Targeting',
  },
  {
    id: 'platform',
    name: 'Platform Manipulation',
    matchKeys: ['leiden_community', 'co_posts_media', 'semantic_similarity'],
    label: 'Platform',
  },
];

function computeTacticScores(
  campaign: CampaignDto
): { label: string; value: number; fullMark: number }[] {
  const allTypes = new Set([
    ...(campaign.coordination_types ?? []),
    ...(campaign.signal_flags ?? []).map((s: SignalFlag) => s.type),
  ]);

  return TACTICS.map((tactic) => {
    const matched = tactic.matchKeys.filter((k) => allTypes.has(k));
    const confidence =
      matched.length > 0 ? Math.min(1, matched.length / Math.max(tactic.matchKeys.length, 1)) : 0;
    return { label: tactic.label, value: Math.round(confidence * 100), fullMark: 100 };
  });
}

function CustomTooltip({
  active,
  payload,
}: {
  active?: boolean;
  payload?: Array<{ value: number; payload: { label: string } }>;
}) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-md border border-border/60 bg-gray-800 px-3 py-2 shadow-xl">
      <p className="text-[10px] font-semibold text-content">{payload[0].payload.label}</p>
      <p className="text-xs font-bold text-accent">{payload[0].value}%</p>
    </div>
  );
}

export function TacticMappingPanel({ campaign }: Props) {
  const data = computeTacticScores(campaign);
  const hasAnyTactic = data.some((d) => d.value > 0);

  return (
    <section aria-label="Tactic mapping" className="space-y-3">
      {!hasAnyTactic ? (
        <div className="flex h-48 items-center justify-center">
          <p className="text-xs text-content-muted">No tactics detected yet</p>
        </div>
      ) : (
        <ResponsiveContainer width="100%" height={260}>
          <RadarChart data={data} cx="50%" cy="50%" outerRadius="75%">
            <PolarGrid stroke="#374151" strokeDasharray="3 3" />
            <PolarAngleAxis dataKey="label" tick={{ fill: '#9ca3af', fontSize: 9 }} />
            <Radar
              name="Tactic Coverage"
              dataKey="value"
              stroke="#06b6d4"
              strokeWidth={2}
              fill="#06b6d4"
              fillOpacity={0.25}
              animationBegin={100}
              animationDuration={1000}
              animationEasing="ease-out"
            />
            <Tooltip content={<CustomTooltip />} />
          </RadarChart>
        </ResponsiveContainer>
      )}

      {/* Legend: detected tactics */}
      <div className="flex flex-wrap gap-2">
        {data.map((d) => (
          <span
            key={d.label}
            className={`rounded-md px-2 py-0.5 text-[10px] font-medium ${
              d.value > 0
                ? 'bg-cyan-500/10 text-accent ring-1 ring-cyan-500/20'
                : 'bg-gray-800/40 text-content-muted'
            }`}
          >
            {d.label} {d.value > 0 ? `${d.value}%` : ''}
          </span>
        ))}
      </div>
    </section>
  );
}
