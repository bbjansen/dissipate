/* eslint-disable max-lines -- TODO: sub-project D, ref docs/audits/2026-06-04-monorepo-refactor-gap-audit.md */
'use client';

import { useCallback } from 'react';
import { useAuthStore } from '@/shared/stores/auth.store';
import type { CampaignDto, RelatedCampaignDto, SignalFlag } from './campaign.types';
import { getThreatLevel } from './campaign.types';
import { getStoredNotes } from './campaign-notes-panel';

interface Props {
  campaign: CampaignDto;
  campaignId: string;
  relatedCampaigns: RelatedCampaignDto[];
}

const THREAT_LABELS: Record<string, string> = {
  high: 'High',
  medium: 'Medium',
  low: 'Low',
};

const SIGNAL_LABELS: Record<string, string> = {
  co_tweet: 'Co-Tweet',
  co_link: 'Co-Link',
  co_reply: 'Co-Reply',
  co_text_paraphrase: 'Text Paraphrase',
  co_hashtag_variant: 'Hashtag Variant',
  burst: 'Burst',
  temporal_co_action: 'Temporal Co-Action',
  leiden_community: 'Leiden Community',
};

function formatDate(iso: string | null): string {
  if (!iso) return '--';
  return new Date(iso).toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function PrintableReport({ campaign, campaignId, relatedCampaigns }: Props) {
  const displayName = campaign.name ?? `Campaign ${campaign.slug}`;
  const threatLevel = getThreatLevel(campaign.coordination_score);
  const scorePct = Math.round(campaign.coordination_score * 100);
  const notes = getStoredNotes(campaignId);

  const breakdown = [
    { label: 'Structural', value: campaign.confidence_structural },
    { label: 'Temporal', value: campaign.confidence_temporal },
    { label: 'Content', value: campaign.confidence_content },
    { label: 'Behavioral', value: campaign.confidence_behavioral },
  ];

  // Group signals by type
  const signals = campaign.signal_flags ?? [];
  const groupedSignals = signals.reduce<Record<string, SignalFlag[]>>((acc, sig) => {
    if (!acc[sig.type]) acc[sig.type] = [];
    acc[sig.type].push(sig);
    return acc;
  }, {});

  return (
    <div className="print-report hidden print:block">
      {/* Header */}
      <div className="print-header">
        <h1 className="print-title">{displayName}</h1>
        <div className="print-meta">
          <span className="print-status">Status: {campaign.status.replace(/_/g, ' ')}</span>
          <span className="print-separator">|</span>
          <span>
            Coordination Score: {scorePct}% ({THREAT_LABELS[threatLevel] ?? threatLevel})
          </span>
          <span className="print-separator">|</span>
          <span>Detected by: {campaign.detected_by}</span>
        </div>
        <div className="print-meta">
          <span>First Activity: {formatDate(campaign.first_activity_at)}</span>
          <span className="print-separator">|</span>
          <span>Last Activity: {formatDate(campaign.last_activity_at)}</span>
          {campaign.peak_activity_at && (
            <>
              <span className="print-separator">|</span>
              <span>Peak Activity: {formatDate(campaign.peak_activity_at)}</span>
            </>
          )}
        </div>
        <div className="print-meta">
          <span>Accounts: {(campaign.account_count ?? 0).toLocaleString()}</span>
          <span className="print-separator">|</span>
          <span>Edges: {(campaign.edge_count ?? 0).toLocaleString()}</span>
          <span className="print-separator">|</span>
          <span>Observations: {(campaign.observation_count ?? 0).toLocaleString()}</span>
          <span className="print-separator">|</span>
          <span>
            Platforms: {campaign.platforms.length > 0 ? campaign.platforms.join(', ') : 'None'}
          </span>
        </div>
      </div>

      {/* Confidence Breakdown */}
      <div className="print-section">
        <h2 className="print-section-title">Confidence Breakdown</h2>
        <table className="print-table">
          <thead>
            <tr>
              <th>Dimension</th>
              <th>Score</th>
              <th>Level</th>
            </tr>
          </thead>
          <tbody>
            {breakdown.map(({ label, value }) => {
              const v = value ?? 0;
              const pct = Math.round(v * 100);
              const level = getThreatLevel(v);
              return (
                <tr key={label}>
                  <td>{label}</td>
                  <td>{pct}%</td>
                  <td>{THREAT_LABELS[level]}</td>
                </tr>
              );
            })}
            <tr className="print-total-row">
              <td>
                <strong>Overall Coordination</strong>
              </td>
              <td>
                <strong>{scorePct}%</strong>
              </td>
              <td>
                <strong>{THREAT_LABELS[threatLevel]}</strong>
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      {/* Coordination Types */}
      {campaign.coordination_types.length > 0 && (
        <div className="print-section">
          <h2 className="print-section-title">Coordination Types</h2>
          <ul className="print-list">
            {campaign.coordination_types.map((t) => (
              <li key={t}>{t.replace(/_/g, ' ')}</li>
            ))}
          </ul>
        </div>
      )}

      {/* Detection Signals */}
      {signals.length > 0 && (
        <div className="print-section">
          <h2 className="print-section-title">Detection Signals</h2>
          <table className="print-table">
            <thead>
              <tr>
                <th>Signal Type</th>
                <th>Count</th>
                <th>Best Confidence</th>
                <th>Total Peers</th>
              </tr>
            </thead>
            <tbody>
              {Object.entries(groupedSignals).map(([type, flags]) => {
                const label = SIGNAL_LABELS[type] ?? type.replace(/_/g, ' ');
                const bestConf = Math.max(...flags.map((f) => f.confidence));
                const totalPeers = flags.reduce(
                  (sum, f) => sum + (f.peer_count ?? f.peer_ids?.length ?? 0),
                  0
                );
                return (
                  <tr key={type}>
                    <td>{label}</td>
                    <td>{flags.length}</td>
                    <td>{Math.round(bestConf * 100)}%</td>
                    <td>{totalPeers}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Narratives */}
      {(campaign.primary_narratives ?? []).length > 0 && (
        <div className="print-section">
          <h2 className="print-section-title">Narratives</h2>
          <ul className="print-list">
            {campaign.primary_narratives!.map((n, i) => (
              <li key={i}>{n}</li>
            ))}
          </ul>
        </div>
      )}

      {/* Hashtags */}
      {(campaign.primary_hashtags ?? []).length > 0 && (
        <div className="print-section">
          <h2 className="print-section-title">Hashtags</h2>
          <ul className="print-list print-inline-list">
            {campaign.primary_hashtags!.map((h, i) => (
              <li key={i}>#{h}</li>
            ))}
          </ul>
        </div>
      )}

      {/* Target Entities */}
      {(campaign.target_entities ?? []).length > 0 && (
        <div className="print-section">
          <h2 className="print-section-title">Target Entities</h2>
          <ul className="print-list">
            {campaign.target_entities!.map((e, i) => (
              <li key={i}>{e}</li>
            ))}
          </ul>
        </div>
      )}

      {/* Related Campaigns */}
      {relatedCampaigns.length > 0 && (
        <div className="print-section">
          <h2 className="print-section-title">Related Campaigns</h2>
          <table className="print-table">
            <thead>
              <tr>
                <th>Campaign</th>
                <th>Status</th>
                <th>Coordination</th>
                <th>Similarity</th>
                <th>Platforms</th>
              </tr>
            </thead>
            <tbody>
              {relatedCampaigns.map((r) => (
                <tr key={r.campaign_id}>
                  <td>{r.name ?? `Campaign ${r.slug}`}</td>
                  <td>{r.status.replace(/_/g, ' ')}</td>
                  <td>{Math.round(r.coordination_score * 100)}%</td>
                  <td>{Math.round(r.similarity_score * 100)}%</td>
                  <td>{r.platforms.join(', ')}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Investigation Notes */}
      {notes.trim().length > 0 && (
        <div className="print-section">
          <h2 className="print-section-title">Investigation Notes</h2>
          <div className="print-notes">
            {notes.split('\n').map((line, i) => (
              <p key={i}>{line || '\u00A0'}</p>
            ))}
          </div>
        </div>
      )}

      {/* Footer */}
      <div className="print-footer">
        <p>Generated by Dissipate</p>
        <p>
          {new Date().toLocaleString('en-US', {
            year: 'numeric',
            month: 'long',
            day: 'numeric',
            hour: '2-digit',
            minute: '2-digit',
          })}
        </p>
      </div>
    </div>
  );
}

export function CampaignReportExport({ campaign, campaignId, relatedCampaigns }: Props) {
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const handleGenerate = useCallback(() => {
    // Render the PrintableReport into a hidden div, extract its HTML, open in new tab
    const container = document.createElement('div');
    document.body.appendChild(container);

    // Use the existing PrintableReport by temporarily showing it
    const reportEl = document.querySelector('.print-report');
    if (reportEl) {
      const clone = reportEl.cloneNode(true) as HTMLElement;
      clone.style.display = 'block';

      const win = window.open('', '_blank');
      if (!win) {
        document.body.removeChild(container);
        return;
      }

      const style = win.document.createElement('style');
      style.textContent = `body{font-family:Georgia,'Times New Roman',serif;font-size:11pt;line-height:1.6;color:#111;max-width:800px;margin:0 auto;padding:40px}h1{font-size:22pt}h2{font-size:14pt;border-bottom:1px solid #ddd;padding-bottom:4px;margin-top:24px}table{width:100%;border-collapse:collapse;margin-top:8px;font-size:10pt}th,td{text-align:left;padding:6px 8px;border-bottom:1px solid #eee}th{background:#f5f5f5}`;
      win.document.head.appendChild(style);
      win.document.title = `${campaign.name ?? campaign.slug} — Report`;
      win.document.body.appendChild(clone);
      setTimeout(() => win.print(), 300);
    }
    document.body.removeChild(container);
  }, [campaign]);

  return (
    <>
      <button
        onClick={handleGenerate}
        disabled={!isAuthenticated}
        title={
          !isAuthenticated ? 'Connect with X to use this feature' : 'Generate printable report'
        }
        className={`flex items-center gap-1.5 rounded-lg border border-border bg-gray-800/60 px-3 py-1.5 text-xs font-medium text-content transition-colors ${!isAuthenticated ? 'opacity-50 cursor-not-allowed' : 'hover:border-gray-600 hover:bg-gray-700 hover:text-white'}`}
      >
        <svg
          className="h-3.5 w-3.5"
          fill="none"
          viewBox="0 0 24 24"
          stroke="currentColor"
          strokeWidth={2}
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M19.5 14.25v-2.625a3.375 3.375 0 00-3.375-3.375h-1.5A1.125 1.125 0 0113.5 7.125v-1.5a3.375 3.375 0 00-3.375-3.375H8.25m2.25 0H5.625c-.621 0-1.125.504-1.125 1.125v17.25c0 .621.504 1.125 1.125 1.125h12.75c.621 0 1.125-.504 1.125-1.125V11.25a9 9 0 00-9-9z"
          />
        </svg>
        Generate Report
      </button>

      {/* Hidden printable view rendered in DOM — cloned to new window on generate */}
      <PrintableReport
        campaign={campaign}
        campaignId={campaignId}
        relatedCampaigns={relatedCampaigns}
      />
    </>
  );
}
