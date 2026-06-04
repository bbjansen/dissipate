/* eslint-disable max-lines -- TODO: sub-project D, ref docs/audits/2026-06-04-monorepo-refactor-gap-audit.md */
'use client';

import { useEffect, useRef } from 'react';
import { apiClient } from '@/shared/api/api.client';
import type { AccountListResponse, Account } from '@/features/accounts/account.types';

interface Props {
  onClose: () => void;
}

function classifyRisk(account: Account): { label: string; color: string } {
  const maxScore = Math.max(account.coordination_score ?? 0, account.automation_score ?? 0);
  if (maxScore >= 0.8) return { label: 'CRITICAL', color: '#b91c1c' };
  if (maxScore >= 0.6) return { label: 'HIGH', color: '#d97706' };
  if (maxScore >= 0.3) return { label: 'MODERATE', color: '#ca8a04' };
  return { label: 'LOW', color: '#16a34a' };
}

function truncatePseudonym(pseudonym: string): string {
  if (!pseudonym) return '--';
  if (pseudonym.length <= 16) return pseudonym;
  return `${pseudonym.slice(0, 10)}\u2026${pseudonym.slice(-4)}`;
}

function buildReportDocument(
  doc: Document,
  data: {
    accounts: Account[];
    reportDate: string;
  }
) {
  const { accounts, reportDate } = data;

  doc.title = 'DISSIPATE \u2014 Account Risk Assessment';

  const style = doc.createElement('style');
  style.textContent = `body{font-family:Georgia,'Times New Roman',serif;font-size:11pt;line-height:1.6;color:#111;max-width:800px;margin:0 auto;padding:40px}.classification{text-align:center;font-size:12pt;font-weight:bold;color:#b91c1c;letter-spacing:3px;margin-bottom:8px;padding:6px;border:2px solid #b91c1c}.report-header{text-align:center;border-bottom:2px solid #333;padding-bottom:16px;margin-bottom:24px}.report-header h1{font-size:22pt;margin:8px 0 4px;letter-spacing:1px}.report-header .subtitle{font-size:12pt;color:#555;margin:4px 0}.report-header .date{font-size:10pt;color:#777}h2{font-size:14pt;border-bottom:1px solid #ddd;padding-bottom:4px;margin-top:28px;margin-bottom:12px}table{width:100%;border-collapse:collapse;margin-top:8px;font-size:10pt}th,td{text-align:left;padding:6px 8px;border-bottom:1px solid #eee}th{background:#f5f5f5;font-weight:bold;border-bottom:2px solid #ddd}.stat-grid{display:grid;grid-template-columns:repeat(3,1fr);gap:12px;margin:12px 0}.stat-box{text-align:center;padding:14px 8px;border:1px solid #ddd;border-radius:6px}.stat-box .value{font-size:20pt;font-weight:bold;display:block;margin-bottom:2px}.stat-box .label{font-size:9pt;color:#666;text-transform:uppercase;letter-spacing:1px}.report-footer{margin-top:40px;padding-top:16px;border-top:2px solid #333;text-align:center;font-size:9pt;color:#777}@media print{body{padding:20px}.classification{page-break-after:avoid}}`;
  doc.head.appendChild(style);

  const body = doc.body;

  function el(tag: string, text: string, className?: string): HTMLElement {
    const e = doc.createElement(tag);
    e.textContent = text;
    if (className) e.className = className;
    return e;
  }

  // Classification header
  body.appendChild(el('div', 'CONFIDENTIAL', 'classification'));

  // Report header
  const header = doc.createElement('div');
  header.className = 'report-header';
  header.appendChild(el('h1', 'DISSIPATE'));
  header.appendChild(el('div', 'Account Risk Assessment Report', 'subtitle'));
  header.appendChild(el('div', reportDate, 'date'));
  body.appendChild(header);

  // Compute summary stats
  const criticalAccounts = accounts.filter((a) => classifyRisk(a).label === 'CRITICAL');
  const highAccounts = accounts.filter((a) => classifyRisk(a).label === 'HIGH');
  const avgAutomation =
    accounts.length > 0
      ? accounts.reduce((sum, a) => sum + (a.automation_score ?? 0), 0) / accounts.length
      : 0;
  const avgCoordination =
    accounts.length > 0
      ? accounts.reduce((sum, a) => sum + (a.coordination_score ?? 0), 0) / accounts.length
      : 0;

  // Summary Stats
  body.appendChild(el('h2', 'Summary'));
  const grid = doc.createElement('div');
  grid.className = 'stat-grid';
  const statItems = [
    { value: String(accounts.length), label: 'Accounts Assessed' },
    { value: String(criticalAccounts.length), label: 'Critical Risk' },
    { value: String(highAccounts.length), label: 'High Risk' },
    { value: `${Math.round(avgAutomation * 100)}%`, label: 'Avg Automation Score' },
    { value: `${Math.round(avgCoordination * 100)}%`, label: 'Avg Coordination Score' },
    {
      value: String(new Set(accounts.map((a) => a.platform)).size),
      label: 'Platforms Represented',
    },
  ];
  for (const s of statItems) {
    const box = doc.createElement('div');
    box.className = 'stat-box';
    box.appendChild(el('span', s.value, 'value'));
    box.appendChild(el('span', s.label, 'label'));
    grid.appendChild(box);
  }
  body.appendChild(grid);

  // Account Risk Table
  body.appendChild(el('h2', 'Account Risk Details'));

  if (accounts.length === 0) {
    body.appendChild(el('p', 'No accounts to assess.'));
  } else {
    const tableEl = doc.createElement('table');
    const thead = doc.createElement('thead');
    const headRow = doc.createElement('tr');
    const headers = [
      '#',
      'Pseudonym',
      'Platform',
      'Automation',
      'Coordination',
      'Observations',
      'Risk',
    ];
    for (const h of headers) {
      headRow.appendChild(el('th', h));
    }
    thead.appendChild(headRow);
    tableEl.appendChild(thead);

    const tbody = doc.createElement('tbody');
    accounts.forEach((account, i) => {
      const risk = classifyRisk(account);
      const tr = doc.createElement('tr');

      const cells = [
        String(i + 1),
        truncatePseudonym(account.pseudonym),
        account.platform,
        `${Math.round((account.automation_score ?? 0) * 100)}%`,
        `${Math.round((account.coordination_score ?? 0) * 100)}%`,
        String(account.observation_count),
        risk.label,
      ];

      cells.forEach((text, ci) => {
        const td = doc.createElement('td');
        td.textContent = text;
        // Color-code the risk column
        if (ci === 6) {
          td.style.color = risk.color;
          td.style.fontWeight = 'bold';
        }
        tr.appendChild(td);
      });

      tbody.appendChild(tr);
    });
    tableEl.appendChild(tbody);
    body.appendChild(tableEl);
  }

  // Risk Distribution Summary
  body.appendChild(el('h2', 'Risk Distribution'));
  const riskCounts: Record<string, number> = { CRITICAL: 0, HIGH: 0, MODERATE: 0, LOW: 0 };
  for (const a of accounts) {
    riskCounts[classifyRisk(a).label]++;
  }
  const distTable = doc.createElement('table');
  const distThead = doc.createElement('thead');
  const distHeadRow = doc.createElement('tr');
  for (const h of ['Risk Level', 'Count', 'Percentage']) {
    distHeadRow.appendChild(el('th', h));
  }
  distThead.appendChild(distHeadRow);
  distTable.appendChild(distThead);
  const distTbody = doc.createElement('tbody');
  const riskColors: Record<string, string> = {
    CRITICAL: '#b91c1c',
    HIGH: '#d97706',
    MODERATE: '#ca8a04',
    LOW: '#16a34a',
  };
  for (const [level, count] of Object.entries(riskCounts)) {
    const tr = doc.createElement('tr');
    const tdLevel = doc.createElement('td');
    tdLevel.textContent = level;
    tdLevel.style.color = riskColors[level];
    tdLevel.style.fontWeight = 'bold';
    tr.appendChild(tdLevel);
    tr.appendChild(el('td', String(count)));
    tr.appendChild(
      el('td', accounts.length > 0 ? `${Math.round((count / accounts.length) * 100)}%` : '0%')
    );
    distTbody.appendChild(tr);
  }
  distTable.appendChild(distTbody);
  body.appendChild(distTable);

  // Footer
  const footer = doc.createElement('div');
  footer.className = 'report-footer';
  footer.appendChild(el('p', 'Generated by Dissipate CIB Detection Platform'));
  footer.appendChild(el('p', reportDate));
  const footerClassification = el('div', 'CONFIDENTIAL', 'classification');
  footerClassification.style.marginTop = '12px';
  footer.appendChild(footerClassification);
  body.appendChild(footer);
}

export function AccountRiskReport({ onClose }: Props) {
  const didRun = useRef(false);

  useEffect(() => {
    if (didRun.current) return;
    didRun.current = true;

    async function generate() {
      try {
        const accountsRes = await apiClient<AccountListResponse>(
          '/accounts?sort=coordination_score&order=desc&limit=50'
        );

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
          accounts: accountsRes.items,
          reportDate,
        });

        setTimeout(() => win.print(), 400);
      } catch (err) {
        console.error('Failed to generate account risk report:', err);
      } finally {
        onClose();
      }
    }

    generate();
  }, [onClose]);

  return null;
}
