/* eslint-disable jsx-a11y/click-events-have-key-events, jsx-a11y/label-has-associated-control, jsx-a11y/no-static-element-interactions, max-lines -- TODO: sub-project D, ref docs/audits/2026-06-04-monorepo-refactor-gap-audit.md */
'use client';

import { useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useCampaignDetail } from './campaign-detail-view.hook';
import { useCampaignList } from './campaign-list-view.hook';
import { ConfidenceRadarChart } from './confidence-radar-chart';
import { CampaignTimelinePanel } from './campaign-timeline-panel';
import { StatusBadge } from '@/shared/components/status-badge';
import {
  getThreatLevel,
  THREAT_COLORS,
  THREAT_TEXT_CLASSES,
  PLATFORM_ICONS,
  formatRelativeTime,
} from './campaign.types';
import type { CampaignDto } from './campaign.types';

/* ---------- Helpers ---------- */

function ConfidenceCompareBar({
  label,
  valueA,
  valueB,
  nameA,
  nameB,
}: {
  label: string;
  valueA: number;
  valueB: number;
  nameA: string;
  nameB: string;
}) {
  const pctA = Math.round(valueA * 100);
  const pctB = Math.round(valueB * 100);
  const threatA = getThreatLevel(valueA);
  const threatB = getThreatLevel(valueB);

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between text-xs">
        <span className="text-content-secondary">{label}</span>
        <div className="flex items-center gap-3">
          <span className={`font-mono font-medium ${THREAT_TEXT_CLASSES[threatA]}`} title={nameA}>
            {pctA}%
          </span>
          <span className="text-content-muted">vs</span>
          <span className={`font-mono font-medium ${THREAT_TEXT_CLASSES[threatB]}`} title={nameB}>
            {pctB}%
          </span>
        </div>
      </div>
      <div className="flex gap-1">
        <div
          className="h-px flex-1 overflow-hidden rounded-full bg-gray-800"
          style={{ height: '1.5px' }}
        >
          <div
            className="h-full rounded-full transition-all duration-500"
            style={{ width: `${pctA}%`, backgroundColor: THREAT_COLORS[threatA] }}
          />
        </div>
        <div
          className="h-px flex-1 overflow-hidden rounded-full bg-gray-800"
          style={{ height: '1.5px' }}
        >
          <div
            className="h-full rounded-full transition-all duration-500"
            style={{ width: `${pctB}%`, backgroundColor: THREAT_COLORS[threatB] }}
          />
        </div>
      </div>
    </div>
  );
}

function StatCompare({
  label,
  valueA,
  valueB,
}: {
  label: string;
  valueA: React.ReactNode;
  valueB: React.ReactNode;
}) {
  return (
    <div className="rounded-md bg-gray-800/40 px-3 py-2.5">
      <p className="text-[10px] font-medium uppercase tracking-wider text-content-muted mb-2">
        {label}
      </p>
      <div className="grid grid-cols-2 gap-2">
        <div className="text-xs font-mono text-content">{valueA}</div>
        <div className="text-xs font-mono text-content">{valueB}</div>
      </div>
    </div>
  );
}

function CampaignHeader({ campaign, color }: { campaign: CampaignDto; color: string }) {
  const displayName = campaign.name ?? `Campaign ${campaign.slug}`;
  const threatLevel = getThreatLevel(campaign.coordination_score);
  const scorePct = Math.round(campaign.coordination_score * 100);

  return (
    <div className="rounded-lg bg-white/[0.02] p-4">
      <div className="flex items-center gap-2 mb-2">
        <span className="h-3 w-3 rounded-full" style={{ backgroundColor: color }} />
        <h3 className="truncate text-xs font-bold text-content">{displayName}</h3>
        <StatusBadge status={campaign.status} />
      </div>
      <div className="flex items-center gap-3">
        <span
          className="h-2.5 w-2.5 rounded-full"
          style={{ backgroundColor: THREAT_COLORS[threatLevel] }}
        />
        <span className={`text-lg font-bold tabular-nums ${THREAT_TEXT_CLASSES[threatLevel]}`}>
          {scorePct}%
        </span>
        <span className="text-xs text-content-muted">coordination</span>
      </div>
      <div className="mt-2 flex flex-wrap gap-1">
        {campaign.platforms.map((p) => (
          <span
            key={p}
            className="inline-flex items-center rounded bg-gray-800 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-cyan-400 ring-1 ring-gray-700"
          >
            {PLATFORM_ICONS[p.toLowerCase()] ?? p.slice(0, 2).toUpperCase()}
          </span>
        ))}
      </div>
      <div className="mt-2 text-xs text-content-muted">
        Last active {formatRelativeTime(campaign.last_activity_at)}
      </div>
    </div>
  );
}

function findOverlappingAccounts(
  graphA: { nodes: { id: string }[] },
  graphB: { nodes: { id: string }[] }
): string[] {
  const setA = new Set(graphA.nodes.map((n) => n.id));
  return graphB.nodes.filter((n) => setA.has(n.id)).map((n) => n.id);
}

/* ---------- Campaign Selector ---------- */

function CampaignSelector() {
  const router = useRouter();
  const [selectedA, setSelectedA] = useState('');
  const [selectedB, setSelectedB] = useState('');

  const { campaigns, isLoading } = useCampaignList();

  const canCompare = selectedA && selectedB && selectedA !== selectedB;

  function handleCompare() {
    if (canCompare) {
      router.push(`/campaigns/compare?a=${selectedA}&b=${selectedB}`);
    }
  }

  return (
    <div className="flex flex-col items-center justify-center p-12 text-center">
      <div className="mb-4 rounded-full bg-cyan-500/10 p-4">
        <svg
          className="h-8 w-8 text-cyan-400"
          fill="none"
          viewBox="0 0 24 24"
          stroke="currentColor"
          strokeWidth={1.5}
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M7.5 21L3 16.5m0 0L7.5 12M3 16.5h13.5m0-13.5L21 7.5m0 0L16.5 12M21 7.5H7.5"
          />
        </svg>
      </div>
      <p className="text-lg font-medium text-content">Compare Campaigns</p>
      <p className="mt-1 text-xs text-content-secondary">
        Select two campaigns to compare side-by-side
      </p>

      <div className="mt-6 w-full max-w-md space-y-4">
        <div>
          <label className="mb-1.5 block text-left text-[10px] font-medium uppercase tracking-wider text-content-muted">
            Campaign A
          </label>
          <select
            value={selectedA}
            onChange={(e) => setSelectedA(e.target.value)}
            disabled={isLoading}
            className="w-full rounded-lg border border-border bg-surface-secondary px-3 py-2 text-xs text-content transition-colors hover:border-gray-600 focus:border-cyan-500 focus:outline-none focus:ring-1 focus:ring-cyan-500/50 disabled:opacity-50"
          >
            <option value="">{isLoading ? 'Loading campaigns...' : 'Select a campaign'}</option>
            {(campaigns ?? []).map((c) => (
              <option
                key={c.campaign_id}
                value={c.campaign_id}
                disabled={c.campaign_id === selectedB}
              >
                {c.name ?? c.slug} ({Math.round(c.coordination_score * 100)}%)
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="mb-1.5 block text-left text-[10px] font-medium uppercase tracking-wider text-content-muted">
            Campaign B
          </label>
          <select
            value={selectedB}
            onChange={(e) => setSelectedB(e.target.value)}
            disabled={isLoading}
            className="w-full rounded-lg border border-border bg-surface-secondary px-3 py-2 text-xs text-content transition-colors hover:border-gray-600 focus:border-cyan-500 focus:outline-none focus:ring-1 focus:ring-cyan-500/50 disabled:opacity-50"
          >
            <option value="">{isLoading ? 'Loading campaigns...' : 'Select a campaign'}</option>
            {(campaigns ?? []).map((c) => (
              <option
                key={c.campaign_id}
                value={c.campaign_id}
                disabled={c.campaign_id === selectedA}
              >
                {c.name ?? c.slug} ({Math.round(c.coordination_score * 100)}%)
              </option>
            ))}
          </select>
        </div>

        {selectedA && selectedB && selectedA === selectedB && (
          <p className="text-xs text-amber-400">Please select two different campaigns to compare</p>
        )}

        <button
          onClick={handleCompare}
          disabled={!canCompare}
          className="w-full rounded-lg bg-cyan-600 px-4 py-2.5 text-xs font-medium text-white transition-colors hover:bg-cyan-500 disabled:cursor-not-allowed disabled:bg-gray-800 disabled:text-content-muted"
        >
          Compare Campaigns
        </button>
      </div>

      <button
        onClick={() => router.push('/campaigns')}
        className="mt-6 rounded-md border border-border px-4 py-2 text-xs text-content transition-colors hover:border-gray-600 hover:text-content"
      >
        Back to campaigns
      </button>
    </div>
  );
}

/* ---------- Main Component ---------- */

export default function CampaignCompareView() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const idA = searchParams.get('a') ?? '';
  const idB = searchParams.get('b') ?? '';

  const detailA = useCampaignDetail(idA);
  const detailB = useCampaignDetail(idB);

  const isLoading = detailA.isLoading || detailB.isLoading;
  const isError = detailA.isError || detailB.isError;

  if (!idA || !idB) {
    return <CampaignSelector />;
  }

  if (isLoading) {
    return (
      <div className="space-y-4 p-6">
        <div className="flex items-center gap-3">
          <div className="h-4 w-20 animate-pulse rounded bg-gray-800" />
          <div className="h-5 w-48 animate-pulse rounded bg-gray-800" />
        </div>
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <div className="h-[400px] animate-pulse rounded-lg bg-gray-800/50" />
          <div className="h-[400px] animate-pulse rounded-lg bg-gray-800/50" />
        </div>
      </div>
    );
  }

  if (isError || !detailA.campaign || !detailB.campaign) {
    return (
      <div className="flex flex-col items-center justify-center p-12 text-center">
        <div className="mb-4 rounded-full bg-red-500/10 p-4">
          <svg
            className="h-8 w-8 text-red-400"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
            strokeWidth={1.5}
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M12 9v3.75m0 3.75h.008v.008H12v-.008zm0 0a.375.375 0 11-.001-.001.375.375 0 01.001.001zM21 12a9 9 0 11-18 0 9 9 0 0118 0z"
            />
          </svg>
        </div>
        <p className="text-lg font-medium text-content">Unable to load campaigns</p>
        <p className="mt-1 text-xs text-content-secondary">
          One or both campaigns could not be found.
        </p>
        <button
          onClick={() => router.push('/campaigns')}
          className="mt-4 rounded-md border border-border px-4 py-2 text-xs text-content transition-colors hover:border-gray-600 hover:text-content"
        >
          Back to campaigns
        </button>
      </div>
    );
  }

  const campA = detailA.campaign;
  const campB = detailB.campaign;
  const nameA = campA.name ?? `Campaign ${campA.slug}`;
  const nameB = campB.name ?? `Campaign ${campB.slug}`;

  const overlappingAccounts = findOverlappingAccounts(detailA.graphData, detailB.graphData);

  // Find shared platforms
  const platformsA = new Set(campA.platforms.map((p) => p.toLowerCase()));
  const sharedPlatforms = campB.platforms.filter((p) => platformsA.has(p.toLowerCase()));

  // Find shared narratives
  const narrativesA = new Set((campA.primary_narratives ?? []).map((n) => n.toLowerCase()));
  const sharedNarratives = (campB.primary_narratives ?? []).filter((n) =>
    narrativesA.has(n.toLowerCase())
  );

  // Find shared hashtags
  const hashtagsA = new Set((campA.primary_hashtags ?? []).map((h) => h.toLowerCase()));
  const sharedHashtags = (campB.primary_hashtags ?? []).filter((h) =>
    hashtagsA.has(h.toLowerCase())
  );

  return (
    <div className="space-y-5 p-6">
      {/* Breadcrumb */}
      <div className="flex items-center gap-3">
        <button
          onClick={() => router.push('/campaigns')}
          className="flex items-center gap-1.5 shrink-0 rounded-md px-2 py-1 text-xs text-content-secondary transition-colors hover:bg-white/[0.04] hover:text-content"
        >
          <svg
            className="h-4 w-4"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
            strokeWidth={2}
          >
            <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 19.5L8.25 12l7.5-7.5" />
          </svg>
          Campaigns
        </button>
        <svg
          className="h-4 w-4 shrink-0 text-gray-700"
          fill="none"
          viewBox="0 0 24 24"
          stroke="currentColor"
          strokeWidth={1.5}
        >
          <path strokeLinecap="round" strokeLinejoin="round" d="M8.25 4.5l7.5 7.5-7.5 7.5" />
        </svg>
        <h1 className="text-lg font-bold text-content">Campaign Comparison</h1>
      </div>

      {/* Campaign Headers side-by-side */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <CampaignHeader campaign={campA} color="#06b6d4" />
        <CampaignHeader campaign={campB} color="#a855f7" />
      </div>

      {/* Confidence Breakdown Comparison */}
      <div className="rounded-lg bg-white/[0.02] p-5 space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-content-secondary">
            Confidence Breakdown
          </h3>
          <div className="flex items-center gap-3 text-xs">
            <span className="flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-cyan-500" />
              <span className="text-content-secondary">{nameA}</span>
            </span>
            <span className="flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-purple-500" />
              <span className="text-content-secondary">{nameB}</span>
            </span>
          </div>
        </div>

        <ConfidenceCompareBar
          label="Structural"
          valueA={campA.confidence_structural ?? 0}
          valueB={campB.confidence_structural ?? 0}
          nameA={nameA}
          nameB={nameB}
        />
        <ConfidenceCompareBar
          label="Temporal"
          valueA={campA.confidence_temporal ?? 0}
          valueB={campB.confidence_temporal ?? 0}
          nameA={nameA}
          nameB={nameB}
        />
        <ConfidenceCompareBar
          label="Content"
          valueA={campA.confidence_content ?? 0}
          valueB={campB.confidence_content ?? 0}
          nameA={nameA}
          nameB={nameB}
        />
        <ConfidenceCompareBar
          label="Behavioral"
          valueA={campA.confidence_behavioral ?? 0}
          valueB={campB.confidence_behavioral ?? 0}
          nameA={nameA}
          nameB={nameB}
        />

        {/* Side-by-side radar charts */}
        <div className="grid grid-cols-2 gap-4 pt-2">
          <div>
            <p className="mb-1 text-center text-[10px] font-medium uppercase tracking-wider text-content-muted">
              {nameA}
            </p>
            <ConfidenceRadarChart
              confidence={{
                structural: campA.confidence_structural,
                temporal: campA.confidence_temporal,
                content: campA.confidence_content,
                behavioral: campA.confidence_behavioral,
              }}
            />
          </div>
          <div>
            <p className="mb-1 text-center text-[10px] font-medium uppercase tracking-wider text-content-muted">
              {nameB}
            </p>
            <ConfidenceRadarChart
              confidence={{
                structural: campB.confidence_structural,
                temporal: campB.confidence_temporal,
                content: campB.confidence_content,
                behavioral: campB.confidence_behavioral,
              }}
            />
          </div>
        </div>
      </div>

      {/* Platform Distribution */}
      <div className="rounded-lg bg-white/[0.02] p-5 space-y-4">
        <h3 className="text-xs font-semibold uppercase tracking-wider text-content-secondary">
          Platform Distribution
        </h3>
        <div className="grid grid-cols-2 gap-4">
          <div>
            <p className="mb-2 text-[10px] font-medium uppercase tracking-wider text-content-muted">
              {nameA}
            </p>
            <div className="flex flex-wrap gap-1.5">
              {campA.platforms.map((p) => {
                const isShared = sharedPlatforms.some((sp) => sp.toLowerCase() === p.toLowerCase());
                return (
                  <span
                    key={p}
                    className={`inline-flex items-center rounded px-2 py-1 text-xs font-bold uppercase tracking-wider ring-1 ${
                      isShared
                        ? 'bg-emerald-500/10 text-emerald-400 ring-emerald-500/30'
                        : 'bg-gray-800 text-cyan-400 ring-gray-700'
                    }`}
                  >
                    {PLATFORM_ICONS[p.toLowerCase()] ?? p.slice(0, 2).toUpperCase()}
                    <span className="ml-1.5 normal-case font-medium">{p}</span>
                  </span>
                );
              })}
            </div>
          </div>
          <div>
            <p className="mb-2 text-[10px] font-medium uppercase tracking-wider text-content-muted">
              {nameB}
            </p>
            <div className="flex flex-wrap gap-1.5">
              {campB.platforms.map((p) => {
                const isShared = sharedPlatforms.some((sp) => sp.toLowerCase() === p.toLowerCase());
                return (
                  <span
                    key={p}
                    className={`inline-flex items-center rounded px-2 py-1 text-xs font-bold uppercase tracking-wider ring-1 ${
                      isShared
                        ? 'bg-emerald-500/10 text-emerald-400 ring-emerald-500/30'
                        : 'bg-gray-800 text-cyan-400 ring-gray-700'
                    }`}
                  >
                    {PLATFORM_ICONS[p.toLowerCase()] ?? p.slice(0, 2).toUpperCase()}
                    <span className="ml-1.5 normal-case font-medium">{p}</span>
                  </span>
                );
              })}
            </div>
          </div>
        </div>
        {sharedPlatforms.length > 0 && (
          <p className="text-xs text-emerald-400">
            {sharedPlatforms.length} shared platform{sharedPlatforms.length !== 1 ? 's' : ''}{' '}
            highlighted in green
          </p>
        )}
      </div>

      {/* Timelines side-by-side */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div>
          <p className="mb-2 text-[10px] font-medium uppercase tracking-wider text-content-muted">
            {nameA}
          </p>
          <CampaignTimelinePanel
            data={detailA.timelineData}
            peakActivity={campA.peak_activity_at ?? null}
            firstObserved={campA.first_activity_at}
            lastObserved={campA.last_activity_at}
          />
        </div>
        <div>
          <p className="mb-2 text-[10px] font-medium uppercase tracking-wider text-content-muted">
            {nameB}
          </p>
          <CampaignTimelinePanel
            data={detailB.timelineData}
            peakActivity={campB.peak_activity_at ?? null}
            firstObserved={campB.first_activity_at}
            lastObserved={campB.last_activity_at}
          />
        </div>
      </div>

      {/* Account Overlap */}
      <div className="rounded-lg bg-white/[0.02] p-5 space-y-4">
        <h3 className="text-xs font-semibold uppercase tracking-wider text-content-secondary">
          Account Overlap
        </h3>
        <div className="grid grid-cols-3 gap-4">
          <StatCompare
            label="Total Accounts"
            valueA={
              <span className="text-lg font-bold">
                {(campA.account_count ?? 0).toLocaleString()}
              </span>
            }
            valueB={
              <span className="text-lg font-bold">
                {(campB.account_count ?? 0).toLocaleString()}
              </span>
            }
          />
          <StatCompare
            label="Observations"
            valueA={
              <span className="text-lg font-bold">
                {(campA.observation_count ?? 0).toLocaleString()}
              </span>
            }
            valueB={
              <span className="text-lg font-bold">
                {(campB.observation_count ?? 0).toLocaleString()}
              </span>
            }
          />
          <StatCompare
            label="Edges"
            valueA={
              <span className="text-lg font-bold">{(campA.edge_count ?? 0).toLocaleString()}</span>
            }
            valueB={
              <span className="text-lg font-bold">{(campB.edge_count ?? 0).toLocaleString()}</span>
            }
          />
        </div>

        {overlappingAccounts.length > 0 ? (
          <div className="rounded-md bg-amber-500/5 border border-amber-500/20 p-3">
            <div className="flex items-center gap-2 mb-2">
              <svg
                className="h-4 w-4 text-amber-400"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
                strokeWidth={2}
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M12 9v3.75m-9.303 3.376c-.866 1.5.217 3.374 1.948 3.374h14.71c1.73 0 2.813-1.874 1.948-3.374L13.949 3.378c-.866-1.5-3.032-1.5-3.898 0L2.697 16.126zM12 15.75h.007v.008H12v-.008z"
                />
              </svg>
              <span className="text-xs font-semibold text-amber-400">
                {overlappingAccounts.length} overlapping account
                {overlappingAccounts.length !== 1 ? 's' : ''} detected
              </span>
            </div>
            <div className="flex flex-wrap gap-1">
              {overlappingAccounts.slice(0, 20).map((id) => (
                <span
                  key={id}
                  className="rounded-md bg-amber-500/10 px-2 py-0.5 text-[10px] font-mono text-amber-300 ring-1 ring-amber-500/20 cursor-pointer hover:bg-amber-500/20 transition-colors"
                  onClick={() => (window.location.href = `/accounts/${id}`)}
                >
                  {id.length > 12 ? `${id.slice(0, 8)}...${id.slice(-4)}` : id}
                </span>
              ))}
              {overlappingAccounts.length > 20 && (
                <span className="text-xs text-amber-500">
                  +{overlappingAccounts.length - 20} more
                </span>
              )}
            </div>
          </div>
        ) : (
          <p className="text-xs text-content-muted">
            No overlapping accounts found in the loaded graph data.
          </p>
        )}
      </div>

      {/* Shared Narratives & Hashtags */}
      {(sharedNarratives.length > 0 || sharedHashtags.length > 0) && (
        <div className="rounded-lg bg-white/[0.02] p-5 space-y-4">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-content-secondary">
            Shared Intelligence
          </h3>
          {sharedNarratives.length > 0 && (
            <div>
              <p className="mb-1.5 text-xs font-medium uppercase tracking-wider text-content-muted">
                Shared Narratives
              </p>
              <div className="flex flex-wrap gap-1">
                {sharedNarratives.map((n, i) => (
                  <span
                    key={i}
                    className="rounded-md bg-emerald-900/20 px-2 py-0.5 text-xs font-medium text-emerald-400 ring-1 ring-emerald-800/30"
                  >
                    {n}
                  </span>
                ))}
              </div>
            </div>
          )}
          {sharedHashtags.length > 0 && (
            <div>
              <p className="mb-1.5 text-xs font-medium uppercase tracking-wider text-content-muted">
                Shared Hashtags
              </p>
              <div className="flex flex-wrap gap-1">
                {sharedHashtags.map((h, i) => (
                  <span
                    key={i}
                    className="rounded-md bg-blue-900/30 px-2 py-0.5 text-xs font-medium text-blue-300 ring-1 ring-blue-800/40"
                  >
                    #{h}
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
