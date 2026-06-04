'use client';

import { useMemo } from 'react';
import { PieChart, Pie, Cell, ResponsiveContainer } from 'recharts';
import { useAccountObservations } from './hooks/use-accounts';
import type { Observation } from './account.types';
import { LoadingSkeleton } from '@/shared/components/loading-skeleton';

interface Props {
  accountId: string;
}

interface SliceEntry {
  name: string;
  value: number;
  color: string;
}

const FIELD_COLORS: Record<string, Record<string, string>> = {
  author_age_range: {
    teen: '#06b6d4',
    young_adult: '#22d3ee',
    adult: '#67e8f9',
    middle_aged: '#a5f3fc',
    senior: '#cffafe',
  },
  author_gender_signals: {
    male: '#06b6d4',
    female: '#22d3ee',
    non_binary: '#67e8f9',
    ambiguous: '#a5f3fc',
  },
  author_socioeconomic: {
    lower: '#06b6d4',
    working: '#22d3ee',
    middle: '#67e8f9',
    upper_middle: '#a5f3fc',
    upper: '#cffafe',
  },
  author_education_level: {
    low: '#06b6d4',
    moderate: '#22d3ee',
    high: '#67e8f9',
    academic: '#a5f3fc',
  },
};

const FIELD_LABELS: Record<string, string> = {
  author_age_range: 'Age Range',
  author_gender_signals: 'Gender Signals',
  author_socioeconomic: 'Socioeconomic',
  author_education_level: 'Education',
};

const FIELDS = [
  'author_age_range',
  'author_gender_signals',
  'author_socioeconomic',
  'author_education_level',
] as const;

type DemoField = (typeof FIELDS)[number];

function label(s: string): string {
  return s.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
}

function aggregate(observations: Observation[], field: DemoField): SliceEntry[] {
  const counts: Record<string, number> = {};

  for (const obs of observations) {
    const val = obs[field];
    if (val && val !== 'unknown') {
      counts[val] = (counts[val] ?? 0) + 1;
    }
  }

  const sorted = Object.entries(counts).sort((a, b) => b[1] - a[1]);
  const topValue = sorted[0]?.[0];
  const colors = FIELD_COLORS[field] ?? {};

  return sorted.map(([name, value]) => ({
    name,
    value,
    color: name === topValue ? (colors[name] ?? '#06b6d4') : (colors[name] ?? '#374151'),
  }));
}

function MiniDonut({ data, fieldLabel }: { data: SliceEntry[]; fieldLabel: string }) {
  const topEntry = data[0];

  if (data.length === 0) {
    return (
      <div className="flex flex-col items-center gap-1">
        <div className="flex h-20 w-20 items-center justify-center">
          <span className="text-[9px] text-content-muted">No data</span>
        </div>
        <span className="text-[9px] text-content-muted">{fieldLabel}</span>
      </div>
    );
  }

  return (
    <div className="flex flex-col items-center gap-1">
      <div className="relative h-20 w-20">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie
              data={data}
              cx="50%"
              cy="50%"
              innerRadius={22}
              outerRadius={36}
              dataKey="value"
              paddingAngle={2}
              isAnimationActive={false}
              stroke="none"
            >
              {data.map((entry, i) => (
                <Cell key={i} fill={entry.color} />
              ))}
            </Pie>
          </PieChart>
        </ResponsiveContainer>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
          <span className="max-w-[50px] truncate text-center text-[8px] font-semibold text-cyan-300">
            {label(topEntry.name)}
          </span>
        </div>
      </div>
      <span className="text-[9px] text-content-muted">{fieldLabel}</span>
    </div>
  );
}

export function DemographicProfile({ accountId }: Props) {
  const { data, isLoading, isError, refetch } = useAccountObservations(accountId);

  const distributions = useMemo(() => {
    const observations = data?.items ?? [];
    return FIELDS.map((field) => ({
      field,
      label: FIELD_LABELS[field],
      data: aggregate(observations, field),
    }));
  }, [data]);

  if (isLoading) {
    return <LoadingSkeleton count={1} className="h-48" />;
  }

  if (isError) {
    return (
      <div className="text-center">
        <p className="text-xs text-red-400">Failed to load demographic data.</p>
        <button
          onClick={() => refetch()}
          className="mt-2 rounded-lg border border-border bg-gray-800 px-3 py-1 text-xs text-content transition-colors hover:border-gray-600 hover:bg-gray-700"
        >
          Retry
        </button>
      </div>
    );
  }

  const observations = data?.items ?? [];
  if (observations.length === 0) {
    return (
      <p className="py-8 text-center text-xs text-content-muted">
        No observation data for demographic analysis.
      </p>
    );
  }

  return (
    <div className="rounded-lg bg-white/[0.02] p-4">
      <h3 className="mb-3 text-[11px] font-semibold uppercase tracking-wider text-content-secondary">
        Demographic Profile
      </h3>
      <div className="grid grid-cols-2 gap-4">
        {distributions.map((dist) => (
          <MiniDonut key={dist.field} data={dist.data} fieldLabel={dist.label} />
        ))}
      </div>
      {/* Legend for top distribution */}
      <div className="mt-3 flex flex-wrap gap-2 border-t border-border pt-3">
        {distributions
          .flatMap((d) => d.data.slice(0, 1))
          .filter((d) => d.name)
          .map((entry) => (
            <span
              key={entry.name}
              className="flex items-center gap-1 text-[9px] text-content-muted"
            >
              <span
                className="inline-block h-1.5 w-1.5 rounded-full"
                style={{ backgroundColor: entry.color }}
              />
              {label(entry.name)}
              <span className="font-mono tabular-nums text-content-muted">{entry.value}</span>
            </span>
          ))}
      </div>
    </div>
  );
}
