/* eslint-disable max-lines -- TODO: sub-project D, ref docs/audits/2026-06-04-monorepo-refactor-gap-audit.md */
'use client';

import { useEffect, useRef } from 'react';
import { apiClient } from '@/shared/api/api.client';
import type { OverviewStats } from '@/features/home/hooks/use-stats';
import type { CampaignListItemDto } from '@/features/campaigns/campaign.types';
import { getThreatLevel } from '@/features/campaigns/campaign.types';
import type { CampaignsListResponse } from '@/features/campaigns/campaign-list-view.hook';
import type { AlertsResponse } from '@/features/alerts/hooks/use-alerts';
import type { AccountListResponse } from '@/features/accounts/account.types';

interface Props {
  onClose: () => void;
}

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

function escapeHtml(str: string): string {
  const div = document.createElement('div');
  div.textContent = str;
  return div.innerHTML;
}

function generateRecommendations(
  campaigns: CampaignListItemDto[],
  stats: OverviewStats,
  alerts: AlertsResponse
): string[] {
  const recs: string[] = [];

  const critical = campaigns.filter((c) => getThreatLevel(c.coordination_score) === 'high');
  if (critical.length > 0) {
    recs.push(
      `${critical.length} campaign${critical.length > 1 ? 's' : ''} at HIGH threat level \u2014 immediate review recommended.`
    );
  }

  const unacked = alerts.items.filter((a) => !a.acknowledged_at);
  if (unacked.length >= 10) {
    recs.push(
      `${unacked.length} unacknowledged alerts detected \u2014 triage backlog requires attention.`
    );
  }

  if (stats.alerts_24h >= 50) {
    recs.push(
      `Alert volume (${stats.alerts_24h} in 24h) is elevated \u2014 consider increasing analyst coverage.`
    );
  }

  const activeStatuses = ['detected', 'under_review', 'confirmed'];
  const activeCampaigns = campaigns.filter((c) => activeStatuses.includes(c.status));
  if (activeCampaigns.length > 5) {
    recs.push(
      `${activeCampaigns.length} active campaigns require ongoing monitoring \u2014 review resource allocation.`
    );
  }

  if (recs.length === 0) {
    recs.push('No critical findings at this time. Continue standard monitoring procedures.');
  }

  return recs;
}

function buildReportDocument(
  doc: Document,
  data: {
    stats: OverviewStats;
    campaigns: CampaignListItemDto[];
    alertsRes: AlertsResponse;
    accountsRes: AccountListResponse;
    reportDate: string;
  }
) {
  const { stats, campaigns, alertsRes, accountsRes, reportDate } = data;
  const recommendations = generateRecommendations(campaigns, stats, alertsRes);

  // Threat level distribution
  const threatDist = { high: 0, medium: 0, low: 0 };
  for (const c of campaigns) {
    threatDist[getThreatLevel(c.coordination_score)]++;
  }

  // Top coordination types
  const typeCount: Record<string, number> = {};
  for (const c of campaigns) {
    for (const t of c.coordination_types) {
      typeCount[t] = (typeCount[t] || 0) + 1;
    }
  }
  const topTypes = Object.entries(typeCount)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 10);

  // Platform distribution
  const platformCount: Record<string, number> = {};
  for (const c of campaigns) {
    for (const p of c.platforms) {
      platformCount[p] = (platformCount[p] || 0) + 1;
    }
  }
  const platformEntries = Object.entries(platformCount).sort((a, b) => b[1] - a[1]);

  // Severity distribution
  const sevCount: Record<string, number> = { critical: 0, high: 0, medium: 0, low: 0, info: 0 };
  for (const a of alertsRes.items) {
    sevCount[a.severity] = (sevCount[a.severity] || 0) + 1;
  }

  // Account risk summary
  const highRiskAccounts = accountsRes.items.filter(
    (a) => (a.coordination_score ?? 0) >= 0.6 || (a.automation_score ?? 0) >= 0.6
  );

  // -- Build DOM --
  doc.title = 'DISSIPATE \u2014 Executive Intelligence Report';

  const style = doc.createElement('style');
  style.textContent = `body{font-family:Georgia,'Times New Roman',serif;font-size:11pt;line-height:1.6;color:#111;max-width:800px;margin:0 auto;padding:40px}.classification{text-align:center;font-size:12pt;font-weight:bold;color:#b91c1c;letter-spacing:3px;margin-bottom:8px;padding:6px;border:2px solid #b91c1c}.report-header{text-align:center;border-bottom:2px solid #333;padding-bottom:16px;margin-bottom:24px}.report-header h1{font-size:22pt;margin:8px 0 4px;letter-spacing:1px}.report-header .subtitle{font-size:12pt;color:#555;margin:4px 0}.report-header .date{font-size:10pt;color:#777}h2{font-size:14pt;border-bottom:1px solid #ddd;padding-bottom:4px;margin-top:28px;margin-bottom:12px}table{width:100%;border-collapse:collapse;margin-top:8px;font-size:10pt}th,td{text-align:left;padding:6px 8px;border-bottom:1px solid #eee}th{background:#f5f5f5;font-weight:bold;border-bottom:2px solid #ddd}.stat-grid{display:grid;grid-template-columns:repeat(3,1fr);gap:12px;margin:12px 0}.stat-box{text-align:center;padding:14px 8px;border:1px solid #ddd;border-radius:6px}.stat-box .value{font-size:20pt;font-weight:bold;display:block;margin-bottom:2px}.stat-box .label{font-size:9pt;color:#666;text-transform:uppercase;letter-spacing:1px}.threat-high{color:#b91c1c}.threat-medium{color:#d97706}.threat-low{color:#16a34a}.rec-list{list-style:none;padding:0}.rec-list li{padding:8px 12px;margin:6px 0;background:#fef9c3;border-left:4px solid #d97706;font-size:10pt}.report-footer{margin-top:40px;padding-top:16px;border-top:2px solid #333;text-align:center;font-size:9pt;color:#777}@media print{body{padding:20px}.classification{page-break-after:avoid}}`;
  doc.head.appendChild(style);

  const body = doc.body;

  // Helper: create text element
  function el(tag: string, text: string, className?: string): HTMLElement {
    const e = doc.createElement(tag);
    e.textContent = text;
    if (className) e.className = className;
    return e;
  }

  // Helper: build table
  function table(headers: string[], rows: string[][]): HTMLTableElement {
    const t = doc.createElement('table');
    const thead = doc.createElement('thead');
    const headRow = doc.createElement('tr');
    for (const h of headers) {
      headRow.appendChild(el('th', h));
    }
    thead.appendChild(headRow);
    t.appendChild(thead);
    const tbody = doc.createElement('tbody');
    for (const row of rows) {
      const tr = doc.createElement('tr');
      for (const cell of row) {
        tr.appendChild(el('td', cell));
      }
      tbody.appendChild(tr);
    }
    t.appendChild(tbody);
    return t;
  }

  // Classification header
  body.appendChild(el('div', 'CONFIDENTIAL', 'classification'));

  // Report header
  const header = doc.createElement('div');
  header.className = 'report-header';
  header.appendChild(el('h1', 'DISSIPATE'));
  header.appendChild(el('div', 'Executive Intelligence Report', 'subtitle'));
  header.appendChild(el('div', reportDate, 'date'));
  body.appendChild(header);

  // -- Threat Landscape --
  body.appendChild(el('h2', 'Threat Landscape'));
  const grid = doc.createElement('div');
  grid.className = 'stat-grid';
  const statItems = [
    { value: stats.observations.toLocaleString(), label: 'Total Observations' },
    { value: stats.accounts.toLocaleString(), label: 'Tracked Accounts' },
    { value: String(campaigns.length), label: 'Campaigns Detected' },
    { value: String(stats.alerts_24h), label: 'Alerts (24h)' },
    { value: String(highRiskAccounts.length), label: 'High-Risk Accounts' },
    { value: String(stats.active_collectors ?? 0), label: 'Active Collectors' },
  ];
  for (const s of statItems) {
    const box = doc.createElement('div');
    box.className = 'stat-box';
    box.appendChild(el('span', s.value, 'value'));
    box.appendChild(el('span', s.label, 'label'));
    grid.appendChild(box);
  }
  body.appendChild(grid);

  // -- Campaign Summary --
  body.appendChild(el('h2', 'Campaign Summary'));
  if (campaigns.length === 0) {
    body.appendChild(el('p', 'No campaigns detected.'));
  } else {
    const sorted = [...campaigns].sort((a, b) => b.coordination_score - a.coordination_score);
    const campaignRows = sorted.map((c) => {
      const threat = getThreatLevel(c.coordination_score);
      return [
        c.name ?? c.slug,
        c.status.replace(/_/g, ' '),
        `${Math.round(c.coordination_score * 100)}%`,
        threat.toUpperCase(),
        String(c.account_count),
        c.platforms.join(', '),
        formatDate(c.last_activity_at),
      ];
    });
    const t = table(
      ['Campaign', 'Status', 'Score', 'Threat', 'Accounts', 'Platforms', 'Last Activity'],
      campaignRows
    );
    // Color-code the threat cells
    const tBody = t.querySelector('tbody');
    if (tBody) {
      const trs = tBody.querySelectorAll('tr');
      trs.forEach((tr, i) => {
        const threat = getThreatLevel(sorted[i].coordination_score);
        const cells = tr.querySelectorAll('td');
        if (cells[3]) cells[3].className = `threat-${threat}`;
      });
    }
    body.appendChild(t);
  }

  // -- Severity Distribution --
  body.appendChild(el('h2', 'Severity Distribution'));
  const sevRows = Object.entries(sevCount)
    .filter(([, v]) => v > 0)
    .sort((a, b) => b[1] - a[1])
    .map(([sev, count]) => {
      const total = alertsRes.items.length || 1;
      return [sev.toUpperCase(), String(count), `${Math.round((count / total) * 100)}%`];
    });
  if (sevRows.length > 0) {
    body.appendChild(table(['Severity', 'Count', 'Percentage'], sevRows));
  } else {
    body.appendChild(el('p', 'No alerts recorded.'));
  }

  // -- Threat Level Distribution --
  body.appendChild(el('h2', 'Threat Level Distribution'));
  const threatRows = [
    [
      'HIGH',
      String(threatDist.high),
      campaigns.length > 0 ? `${Math.round((threatDist.high / campaigns.length) * 100)}%` : '0%',
    ],
    [
      'MEDIUM',
      String(threatDist.medium),
      campaigns.length > 0 ? `${Math.round((threatDist.medium / campaigns.length) * 100)}%` : '0%',
    ],
    [
      'LOW',
      String(threatDist.low),
      campaigns.length > 0 ? `${Math.round((threatDist.low / campaigns.length) * 100)}%` : '0%',
    ],
  ];
  const threatTable = table(['Level', 'Campaigns', 'Percentage'], threatRows);
  const threatTbody = threatTable.querySelector('tbody');
  if (threatTbody) {
    const trs = threatTbody.querySelectorAll('tr');
    const classes = ['threat-high', 'threat-medium', 'threat-low'];
    trs.forEach((tr, i) => {
      const firstCell = tr.querySelector('td');
      if (firstCell) firstCell.className = classes[i];
    });
  }
  body.appendChild(threatTable);

  // -- Top Coordination Types --
  body.appendChild(el('h2', 'Top Coordination Types'));
  if (topTypes.length === 0) {
    body.appendChild(el('p', 'No coordination types recorded.'));
  } else {
    const typeRows = topTypes.map(([type, count], i) => [
      String(i + 1),
      type.replace(/_/g, ' '),
      String(count),
    ]);
    body.appendChild(table(['#', 'Type', 'Occurrences'], typeRows));
  }

  // -- Platform Activity --
  body.appendChild(el('h2', 'Platform Activity'));
  if (platformEntries.length === 0) {
    body.appendChild(el('p', 'No platform data available.'));
  } else {
    const platRows = platformEntries.map(([platform, count]) => [
      escapeHtml(platform),
      String(count),
    ]);
    body.appendChild(table(['Platform', 'Campaigns'], platRows));
  }

  // -- Recommendations --
  body.appendChild(el('h2', 'Recommendations'));
  const ul = doc.createElement('ul');
  ul.className = 'rec-list';
  for (const r of recommendations) {
    ul.appendChild(el('li', r));
  }
  body.appendChild(ul);

  // -- Footer --
  const footer = doc.createElement('div');
  footer.className = 'report-footer';
  footer.appendChild(el('p', 'Generated by Dissipate CIB Detection Platform'));
  footer.appendChild(el('p', reportDate));
  const footerClassification = el('div', 'CONFIDENTIAL', 'classification');
  footerClassification.style.marginTop = '12px';
  footer.appendChild(footerClassification);
  body.appendChild(footer);
}

export function ExecutiveSummaryReport({ onClose }: Props) {
  const didRun = useRef(false);

  useEffect(() => {
    if (didRun.current) return;
    didRun.current = true;

    async function generate() {
      try {
        const [stats, campaignsRes, alertsRes, accountsRes] = await Promise.all([
          apiClient<OverviewStats>('/stats/overview'),
          apiClient<CampaignsListResponse>('/v1/campaigns'),
          apiClient<AlertsResponse>('/alerts?limit=100'),
          apiClient<AccountListResponse>('/accounts?sort=coordination_score&order=desc&limit=50'),
        ]);

        const campaigns = campaignsRes.items;
        const reportDate = new Date().toLocaleDateString('en-US', {
          year: 'numeric',
          month: 'long',
          day: 'numeric',
          hour: '2-digit',
          minute: '2-digit',
        });

        const win = window.open('', '_blank');
        if (!win) {
          onClose();
          return;
        }

        buildReportDocument(win.document, {
          stats,
          campaigns,
          alertsRes,
          accountsRes,
          reportDate,
        });

        setTimeout(() => win.print(), 400);
      } catch (err) {
        console.error('Failed to generate executive summary report:', err);
      } finally {
        onClose();
      }
    }

    generate();
  }, [onClose]);

  return null;
}
