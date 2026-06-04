/* eslint-disable max-lines -- TODO: sub-project D, ref docs/audits/2026-06-04-monorepo-refactor-gap-audit.md */
'use client';

import React, { useMemo } from 'react';
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  PieChart,
  Pie,
  Cell,
  ResponsiveContainer,
} from 'recharts';
import type { ActivityFeedItem } from '@/features/home/hooks/use-stats';

/* ── colour maps ─────────────────────────────────────────── */

const CATEGORY_COLORS: Record<string, string> = {
  health: '#22c55e',
  election: '#3b82f6',
  economic: '#f59e0b',
  military: '#ef4444',
  technology: '#a855f7',
  climate: '#14b8a6',
  education: '#6366f1',
  justice: '#f97316',
  identity: '#ec4899',
  media: '#0ea5e9',
  governance: '#8b5cf6',
  other: '#6b7280',
};

const THREAT_COLORS: Record<string, string> = {
  none: '#6b7280',
  implicit: '#f59e0b',
  veiled: '#f97316',
  explicit: '#ef4444',
  actionable: '#f43f5e',
};

/* ── helpers ──────────────────────────────────────────────── */

function bucketTime(iso: string | undefined | null): string {
  if (!iso) return new Date(0).toISOString();
  const d = new Date(iso);
  if (isNaN(d.getTime())) return new Date(0).toISOString();
  const m = d.getMinutes();
  d.setMinutes(m - (m % 10), 0, 0);
  return d.toISOString();
}

function fmtTime(iso: string): string {
  const d = new Date(iso);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

/* ── 1. Narrative Timeline ───────────────────────────────── */

function NarrativeTimeline({ items }: { items: ActivityFeedItem[] }) {
  const { data, categories } = useMemo(() => {
    const buckets: Record<string, Record<string, number>> = {};
    const cats = new Set<string>();

    for (const item of items) {
      const key = bucketTime(item.llm_enriched_at);
      if (!buckets[key]) buckets[key] = {};
      const cat = item.narrative_domain ?? 'other';
      cats.add(cat);
      buckets[key][cat] = (buckets[key][cat] ?? 0) + 1;
    }

    const sorted = Object.entries(buckets)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([time, counts]) => ({ time, ...counts }));

    return { data: sorted, categories: Array.from(cats) };
  }, [items]);

  if (data.length === 0) return <p className="text-xs text-content-muted">No timeline data</p>;

  return (
    <ResponsiveContainer width="100%" height={180}>
      <AreaChart data={data} margin={{ top: 4, right: 4, bottom: 0, left: -20 }}>
        <defs>
          {categories.map((cat) => (
            <linearGradient key={cat} id={`ag-${cat}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={CATEGORY_COLORS[cat] ?? '#6b7280'} stopOpacity={0.4} />
              <stop
                offset="100%"
                stopColor={CATEGORY_COLORS[cat] ?? '#6b7280'}
                stopOpacity={0.04}
              />
            </linearGradient>
          ))}
        </defs>
        <XAxis
          dataKey="time"
          tickFormatter={fmtTime}
          tick={{ fontSize: 9, fill: '#6b7280' }}
          axisLine={false}
          tickLine={false}
        />
        <YAxis
          allowDecimals={false}
          tick={{ fontSize: 9, fill: '#6b7280' }}
          axisLine={false}
          tickLine={false}
        />
        <Tooltip
          contentStyle={{
            backgroundColor: '#111827',
            border: '1px solid #374151',
            borderRadius: 8,
            fontSize: 10,
          }}
          labelFormatter={fmtTime}
          itemStyle={{ color: '#d1d5db', fontSize: 10 }}
        />
        {categories.map((cat) => (
          <Area
            key={cat}
            type="monotone"
            dataKey={cat}
            stackId="1"
            stroke={CATEGORY_COLORS[cat] ?? '#6b7280'}
            fill={`url(#ag-${cat})`}
            strokeWidth={1.5}
            dot={false}
            isAnimationActive={false}
          />
        ))}
      </AreaChart>
    </ResponsiveContainer>
  );
}

/* ── 2. Tactic Heatmap ───────────────────────────────────── */

function TacticHeatmap({ items }: { items: ActivityFeedItem[] }) {
  const { tactics, matrix } = useMemo(() => {
    const pairCounts: Record<string, number> = {};
    const tacticSet = new Set<string>();

    for (const item of items) {
      const t = (item.manipulation_tactics ?? []).filter((x) => x !== 'none');
      for (const a of t) tacticSet.add(a);
      for (let i = 0; i < t.length; i++) {
        for (let j = i; j < t.length; j++) {
          const key = [t[i], t[j]].sort().join('|');
          pairCounts[key] = (pairCounts[key] ?? 0) + 1;
        }
      }
    }

    const sorted = Array.from(tacticSet).sort();
    const top = sorted.slice(0, 8);
    const grid: number[][] = [];
    let max = 0;

    for (let r = 0; r < top.length; r++) {
      grid[r] = [];
      for (let c = 0; c < top.length; c++) {
        const key = [top[r], top[c]].sort().join('|');
        const v = pairCounts[key] ?? 0;
        grid[r][c] = v;
        if (v > max) max = v;
      }
    }

    return { tactics: top, matrix: grid, max };
  }, [items]);

  if (tactics.length === 0) return <p className="text-xs text-content-muted">No tactic data</p>;

  const max = Math.max(...matrix.flat(), 1);

  function cellColor(v: number): string {
    if (v === 0) return '#1f2937';
    const t = Math.min(v / max, 1);
    if (t < 0.33) return '#134e4a';
    if (t < 0.66) return '#0f766e';
    return '#0d9488';
  }

  return (
    <div className="overflow-x-auto" style={{ maxHeight: 200 }}>
      <div
        className="inline-grid gap-px"
        style={{ gridTemplateColumns: `80px repeat(${tactics.length}, 28px)` }}
      >
        {/* header row */}
        <div />
        {tactics.map((t) => (
          <div key={t} className="text-[8px] text-content-muted truncate text-center" title={t}>
            {t.slice(0, 4)}
          </div>
        ))}
        {/* data rows */}
        {tactics.map((row, r) => (
          <React.Fragment key={`row-${row}`}>
            <div
              className="text-[9px] text-content-secondary truncate pr-1 flex items-center"
              title={row}
            >
              {row.replace(/_/g, ' ')}
            </div>
            {tactics.map((_, c) => (
              <div
                key={`${r}-${c}`}
                className="w-7 h-7 rounded-sm flex items-center justify-center text-[8px] text-content"
                style={{ backgroundColor: cellColor(matrix[r][c]) }}
                title={`${row} / ${tactics[c]}: ${matrix[r][c]}`}
              >
                {matrix[r][c] > 0 ? matrix[r][c] : ''}
              </div>
            ))}
          </React.Fragment>
        ))}
      </div>
    </div>
  );
}

/* ── 3. Entity Co-occurrence Mini Graph ──────────────────── */

function EntityGraph({ items }: { items: ActivityFeedItem[] }) {
  const { nodes, edges } = useMemo(() => {
    // Extract entities from extracted_entities field, falling back to key_claims
    const entityBuckets: Record<string, Set<string>> = {};

    for (const item of items) {
      const obsId = item.observation_id;
      const entities: string[] = [];

      if (item.extracted_entities && item.extracted_entities.length > 0) {
        for (const ent of item.extracted_entities) {
          const name = (ent.name ?? ent.entity ?? ent.label ?? '') as string;
          if (name) entities.push(name);
        }
      } else if (item.key_claims && item.key_claims.length > 0) {
        // Use first 2-3 words of each claim as a proxy entity
        for (const claim of item.key_claims) {
          const short = claim.split(/\s+/).slice(0, 3).join(' ');
          if (short.length > 2) entities.push(short);
        }
      }

      for (const e of entities) {
        if (!entityBuckets[e]) entityBuckets[e] = new Set();
        entityBuckets[e].add(obsId);
      }
    }

    // Pick top entities by frequency
    const ranked = Object.entries(entityBuckets)
      .sort((a, b) => b[1].size - a[1].size)
      .slice(0, 10);

    const names = ranked.map(([n]) => n);
    const edgeList: { from: number; to: number; weight: number }[] = [];

    for (let i = 0; i < names.length; i++) {
      for (let j = i + 1; j < names.length; j++) {
        const shared = [...entityBuckets[names[i]]].filter((id) =>
          entityBuckets[names[j]].has(id)
        ).length;
        if (shared > 0) edgeList.push({ from: i, to: j, weight: shared });
      }
    }

    return { nodes: names, edges: edgeList };
  }, [items]);

  if (nodes.length === 0) return <p className="text-xs text-content-muted">No entity data</p>;

  const cx = 140;
  const cy = 100;
  const r = 80;
  const positions = nodes.map((_, i) => {
    const angle = (2 * Math.PI * i) / nodes.length - Math.PI / 2;
    return { x: cx + r * Math.cos(angle), y: cy + r * Math.sin(angle) };
  });

  return (
    <svg viewBox="0 0 280 200" className="w-full" style={{ height: 200 }}>
      {/* edges */}
      {edges.map((e, i) => (
        <line
          key={i}
          x1={positions[e.from].x}
          y1={positions[e.from].y}
          x2={positions[e.to].x}
          y2={positions[e.to].y}
          stroke="#4b5563"
          strokeWidth={Math.min(e.weight, 3)}
          strokeOpacity={0.5}
        />
      ))}
      {/* nodes */}
      {positions.map((pos, i) => (
        <g key={i}>
          <circle cx={pos.x} cy={pos.y} r={6} fill="#22d3ee" fillOpacity={0.8} />
          <text
            x={pos.x}
            y={pos.y + 14}
            textAnchor="middle"
            fill="#e5e7eb"
            fontSize={7}
            className="select-none"
          >
            {nodes[i].length > 16 ? nodes[i].slice(0, 14) + '..' : nodes[i]}
          </text>
        </g>
      ))}
    </svg>
  );
}

/* ── 4. Threat Level Gauge ───────────────────────────────── */

function ThreatGauge({ items }: { items: ActivityFeedItem[] }) {
  const { data, flaggedPct } = useMemo(() => {
    const counts: Record<string, number> = {
      none: 0,
      implicit: 0,
      veiled: 0,
      explicit: 0,
      actionable: 0,
    };

    for (const item of items) {
      const lvl = item.threat_level ?? 'none';
      counts[lvl] = (counts[lvl] ?? 0) + 1;
    }

    const total = items.length || 1;
    const flagged = total - counts.none;
    const pct = Math.round((flagged / total) * 100);

    const d = Object.entries(counts)
      .filter(([, v]) => v > 0)
      .map(([name, value]) => ({ name, value, color: THREAT_COLORS[name] ?? '#6b7280' }));

    return { data: d, flaggedPct: pct };
  }, [items]);

  if (data.length === 0) return <p className="text-xs text-content-muted">No threat data</p>;

  return (
    <div className="relative">
      <ResponsiveContainer width="100%" height={180}>
        <PieChart>
          <Pie
            data={data}
            cx="50%"
            cy="50%"
            innerRadius={50}
            outerRadius={72}
            dataKey="value"
            paddingAngle={2}
            isAnimationActive={false}
          >
            {data.map((entry, i) => (
              <Cell key={i} fill={entry.color} stroke="transparent" />
            ))}
          </Pie>
          <Tooltip
            contentStyle={{
              backgroundColor: '#111827',
              border: '1px solid #374151',
              borderRadius: 8,
              fontSize: 10,
            }}
            itemStyle={{ color: '#d1d5db', fontSize: 10 }}
          />
        </PieChart>
      </ResponsiveContainer>
      {/* center label */}
      <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
        <span className="text-lg font-bold font-mono text-content">{flaggedPct}%</span>
        <span className="text-[9px] text-content-secondary uppercase tracking-wider">flagged</span>
      </div>
    </div>
  );
}

/* ── Card wrapper ────────────────────────────────────────── */

function ChartCard({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="p-2">
      <h3 className="mb-2 text-[10px] font-semibold uppercase tracking-wider text-content-secondary">
        {title}
      </h3>
      {children}
    </div>
  );
}

/* ── Individually exported panels ────────────────────────── */

export function NarrativeTimelinePanel({ items }: { items: ActivityFeedItem[] }) {
  if (items.length === 0) return <p className="text-xs text-content-muted">No timeline data</p>;
  return (
    <ChartCard title="Narrative Timeline">
      <NarrativeTimeline items={items} />
    </ChartCard>
  );
}

export function ThreatGaugePanel({ items }: { items: ActivityFeedItem[] }) {
  if (items.length === 0) return <p className="text-xs text-content-muted">No threat data</p>;
  return (
    <ChartCard title="Threat Level">
      <ThreatGauge items={items} />
    </ChartCard>
  );
}

export function TacticHeatmapPanel({ items }: { items: ActivityFeedItem[] }) {
  if (items.length === 0) return <p className="text-xs text-content-muted">No tactic data</p>;
  return (
    <ChartCard title="Tactic Heatmap">
      <TacticHeatmap items={items} />
    </ChartCard>
  );
}

export function EntityGraphPanel({ items }: { items: ActivityFeedItem[] }) {
  if (items.length === 0) return <p className="text-xs text-content-muted">No entity data</p>;
  return (
    <ChartCard title="Entity Co-occurrence">
      <EntityGraph items={items} />
    </ChartCard>
  );
}

/* ── Exported composite (kept for backwards compat) ─────── */

interface ActivityChartsProps {
  items: ActivityFeedItem[];
}

export function ActivityCharts({ items }: ActivityChartsProps) {
  if (items.length === 0) return null;

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
      <NarrativeTimelinePanel items={items} />
      <ThreatGaugePanel items={items} />
      <TacticHeatmapPanel items={items} />
      <EntityGraphPanel items={items} />
    </div>
  );
}
