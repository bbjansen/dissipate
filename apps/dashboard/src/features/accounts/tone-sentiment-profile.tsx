'use client';

import { useMemo } from 'react';
import { useAccountObservations } from './hooks/use-accounts';
import { LoadingSkeleton } from '@/shared/components/loading-skeleton';
import { LucideIcon } from '@/shared/components/lucide-icon';
import {
  formatEnumLabel,
  notableValues,
  sentimentMeta,
  emotionMeta,
  threatMeta,
  SENTIMENT_META,
  EMOTION_META,
} from '@/shared/enrichment/enrichment-labels';

interface Props {
  accountId: string;
}

interface Tally {
  key: string;
  label: string;
  count: number;
  hex: string;
}

function DistributionBar({ title, tallies }: { title: string; tallies: Tally[] }) {
  const total = tallies.reduce((sum, t) => sum + t.count, 0);
  if (total === 0) return null;
  return (
    <div>
      <p className="mb-1 text-[10px] font-semibold uppercase tracking-wider text-content-muted">
        {title}
      </p>
      <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-white/5">
        {tallies.map((t) => (
          <div
            key={t.key}
            title={`${t.label}: ${t.count}`}
            style={{ width: `${(t.count / total) * 100}%`, backgroundColor: t.hex }}
          />
        ))}
      </div>
      <div className="mt-1.5 flex flex-wrap gap-x-3 gap-y-1">
        {tallies.map((t) => (
          <span
            key={t.key}
            className="inline-flex items-center gap-1 text-[10px] text-content-secondary"
          >
            <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: t.hex }} />
            {t.label}
            <span className="font-mono text-content-muted">{t.count}</span>
          </span>
        ))}
      </div>
    </div>
  );
}

export function ToneSentimentProfile({ accountId }: Props) {
  const { data, isLoading, isError, refetch } = useAccountObservations(accountId);

  const { sentiment, emotion, threat, tones } = useMemo(() => {
    const observations = data?.items ?? [];
    const sentimentCounts: Record<string, number> = {};
    const emotionCounts: Record<string, number> = {};
    const threatCounts: Record<string, number> = {};
    const toneCounts: Record<string, number> = {};

    for (const obs of observations) {
      const s = obs.cc_sentiment;
      if (s && sentimentMeta(s)) sentimentCounts[s] = (sentimentCounts[s] ?? 0) + 1;

      const e = obs.emotional_valence;
      if (e && e !== 'neutral' && EMOTION_META[e]) emotionCounts[e] = (emotionCounts[e] ?? 0) + 1;

      const t = threatMeta(obs.threat_level);
      if (t.rank > 0)
        threatCounts[obs.threat_level as string] =
          (threatCounts[obs.threat_level as string] ?? 0) + 1;

      for (const tone of notableValues(obs.tone_labels)) {
        toneCounts[tone] = (toneCounts[tone] ?? 0) + 1;
      }
    }

    const sentimentTally: Tally[] = Object.entries(sentimentCounts)
      .sort((a, b) => b[1] - a[1])
      .map(([key, count]) => ({
        key,
        label: SENTIMENT_META[key]?.label ?? formatEnumLabel(key),
        count,
        hex: SENTIMENT_META[key]?.hex ?? '#6b7280',
      }));

    const emotionTally: Tally[] = Object.entries(emotionCounts)
      .sort((a, b) => b[1] - a[1])
      .map(([key, count]) => ({
        key,
        label: emotionMeta(key).label,
        count,
        hex: emotionMeta(key).hex,
      }));

    const threatTally: Tally[] = Object.entries(threatCounts)
      .sort((a, b) => threatMeta(b[0]).rank - threatMeta(a[0]).rank)
      .map(([key, count]) => ({
        key,
        label: threatMeta(key).label,
        count,
        hex: threatMeta(key).hex,
      }));

    const toneTally = Object.entries(toneCounts).sort((a, b) => b[1] - a[1]);

    return {
      sentiment: sentimentTally,
      emotion: emotionTally,
      threat: threatTally,
      tones: toneTally,
    };
  }, [data]);

  if (isLoading) return <LoadingSkeleton count={1} className="h-44" />;

  if (isError) {
    return (
      <div className="text-center">
        <p className="text-xs text-red-400">Failed to load tone data.</p>
        <button
          onClick={() => refetch()}
          className="mt-2 rounded-lg border border-border bg-gray-800 px-3 py-1 text-xs text-content transition-colors hover:border-gray-600 hover:bg-gray-700"
        >
          Retry
        </button>
      </div>
    );
  }

  const isEmpty =
    sentiment.length === 0 && emotion.length === 0 && threat.length === 0 && tones.length === 0;
  if (isEmpty) {
    return (
      <p className="py-8 text-center text-xs text-content-muted">
        No tone or sentiment signals for this account.
      </p>
    );
  }

  return (
    <div className="space-y-4 rounded-lg bg-white/[0.02] p-4">
      <h3 className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-content-secondary">
        <LucideIcon name="message-circle" size={12} strokeWidth={2} />
        Tone &amp; Sentiment
      </h3>

      <DistributionBar title="Sentiment" tallies={sentiment} />
      <DistributionBar title="Emotional Valence" tallies={emotion} />
      <DistributionBar title="Threat Level" tallies={threat} />

      {tones.length > 0 && (
        <div>
          <p className="mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-content-muted">
            Tone Labels
          </p>
          <div className="flex flex-wrap gap-1.5">
            {tones.map(([tone, count]) => (
              <span
                key={tone}
                className="inline-flex items-center gap-1 rounded bg-sky-500/10 px-1.5 py-0.5 text-[10px] text-sky-300 ring-1 ring-sky-500/15"
              >
                {formatEnumLabel(tone)}
                <span className="font-mono text-content-muted">{count}</span>
              </span>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
