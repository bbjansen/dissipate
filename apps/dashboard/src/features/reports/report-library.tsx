/* eslint-disable max-lines -- TODO: sub-project D, ref docs/audits/2026-06-04-monorepo-refactor-gap-audit.md */
'use client';

import { useState, useCallback } from 'react';
import { useGeneratedReports, type GeneratedReport } from './hooks/use-reports';
import { apiClient } from '@/shared/api/api.client';

const LIMIT = 10;

const TEMPLATE_STYLES: Record<string, { bg: string; text: string }> = {
  executive_summary: { bg: 'bg-indigo-900/30', text: 'text-indigo-300' },
  account_risk: { bg: 'bg-amber-900/30', text: 'text-amber-300' },
  alert_summary: { bg: 'bg-red-900/30', text: 'text-red-300' },
  campaign_detail: { bg: 'bg-cyan-900/30', text: 'text-cyan-300' },
  'threat-intel-brief': { bg: 'bg-red-900/30', text: 'text-red-300' },
  'entity-network': { bg: 'bg-emerald-900/30', text: 'text-emerald-300' },
  'demographic-analysis': { bg: 'bg-violet-900/30', text: 'text-violet-300' },
  'network-analysis': { bg: 'bg-sky-900/30', text: 'text-sky-300' },
  'compliance-audit': { bg: 'bg-slate-800/60', text: 'text-slate-300' },
};

const TEMPLATE_LABELS: Record<string, string> = {
  executive_summary: 'Executive Summary',
  account_risk: 'Account Risk',
  alert_summary: 'Alert Summary',
  campaign_detail: 'Campaign Detail',
  'threat-intel-brief': 'Threat Intel Brief',
  'entity-network': 'Entity Network',
  'demographic-analysis': 'Demographic Analysis',
  'network-analysis': 'Network Analysis',
  'compliance-audit': 'Compliance Audit',
};

function formatDate(iso: string): string {
  return new Date(iso).toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function templateBadge(template: string) {
  const style = TEMPLATE_STYLES[template] ?? { bg: 'bg-gray-800', text: 'text-content' };
  const label = TEMPLATE_LABELS[template] ?? template;
  return (
    <span
      className={`inline-flex rounded-full px-2 py-0.5 text-xs font-medium ${style.bg} ${style.text}`}
    >
      {label}
    </span>
  );
}

async function fetchReportHtml(id: string): Promise<string> {
  const report = await apiClient<GeneratedReport & { html_content: string }>(
    `/reports/generated/${id}`
  );
  return report.html_content;
}

function openReportInNewTab(html: string, title: string): void {
  const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const win = window.open(url, '_blank');
  if (win) {
    win.addEventListener('load', () => {
      win.document.title = title;
    });
  }
  // Revoke after a short delay to allow the tab to load
  setTimeout(() => URL.revokeObjectURL(url), 5_000);
}

function downloadReportHtml(html: string, title: string): void {
  const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = `${title.replace(/[^a-zA-Z0-9_-]/g, '_')}.html`;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
}

export function ReportLibrary() {
  const [page, setPage] = useState(1);
  const { data, isLoading } = useGeneratedReports({ page, limit: LIMIT });
  const [loadingId, setLoadingId] = useState<string | null>(null);

  const handleView = useCallback(async (report: GeneratedReport) => {
    setLoadingId(report.id);
    try {
      const html = await fetchReportHtml(report.id);
      openReportInNewTab(html, report.title);
    } finally {
      setLoadingId(null);
    }
  }, []);

  const handleDownload = useCallback(async (report: GeneratedReport) => {
    setLoadingId(report.id);
    try {
      const html = await fetchReportHtml(report.id);
      downloadReportHtml(html, report.title);
    } finally {
      setLoadingId(null);
    }
  }, []);

  const items = data?.items ?? [];
  const totalPages = data?.totalPages ?? 0;

  return (
    <div className="rounded-xl border border-border/60 bg-surface-card p-5">
      <div className="mb-4">
        <h2 className="text-xs font-semibold text-content uppercase tracking-wider">
          Generated Reports
        </h2>
        <p className="mt-0.5 text-xs text-content-muted">
          Browse and download previously generated reports
        </p>
      </div>

      {isLoading ? (
        <div className="flex items-center justify-center py-12">
          <div className="h-5 w-5 animate-spin rounded-full border-2 border-gray-600 border-t-cyan-400" />
        </div>
      ) : items.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-12 text-center">
          <svg
            className="mb-3 h-10 w-10 text-gray-700"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
            strokeWidth={1}
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M19.5 14.25v-2.625a3.375 3.375 0 00-3.375-3.375h-1.5A1.125 1.125 0 0113.5 7.125v-1.5a3.375 3.375 0 00-3.375-3.375H8.25m2.25 0H5.625c-.621 0-1.125.504-1.125 1.125v17.25c0 .621.504 1.125 1.125 1.125h12.75c.621 0 1.125-.504 1.125-1.125V11.25a9 9 0 00-9-9z"
            />
          </svg>
          <p className="text-xs text-content-muted">No reports generated yet</p>
          <p className="mt-1 text-xs text-content-muted">
            Reports will appear here once scheduled or manually generated
          </p>
        </div>
      ) : (
        <>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-border/60 text-xs font-medium uppercase tracking-wider text-content-muted">
                  <th className="pb-2 pr-4">Title</th>
                  <th className="pb-2 pr-4">Template</th>
                  <th className="pb-2 pr-4">Generated</th>
                  <th className="pb-2 pr-4">By</th>
                  <th className="pb-2">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-800/40">
                {items.map((report) => (
                  <tr key={report.id} className="group">
                    <td className="py-3 pr-4 text-content font-medium max-w-xs truncate">
                      {report.title}
                    </td>
                    <td className="py-3 pr-4">{templateBadge(report.template)}</td>
                    <td className="py-3 pr-4 text-xs text-content-muted tabular-nums whitespace-nowrap">
                      {formatDate(report.created_at)}
                    </td>
                    <td className="py-3 pr-4 text-xs text-content-muted">
                      {report.generated_by ?? '--'}
                    </td>
                    <td className="py-3">
                      <div className="flex items-center gap-2">
                        <button
                          onClick={() => handleView(report)}
                          disabled={loadingId === report.id}
                          className="flex items-center gap-1 rounded px-2 py-1 text-xs text-cyan-400 transition-colors hover:bg-cyan-900/20 disabled:opacity-50"
                          title="View report in new tab"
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
                              d="M2.036 12.322a1.012 1.012 0 010-.639C3.423 7.51 7.36 4.5 12 4.5c4.638 0 8.573 3.007 9.963 7.178.07.207.07.431 0 .639C20.577 16.49 16.64 19.5 12 19.5c-4.638 0-8.573-3.007-9.963-7.178z"
                            />
                            <path
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              d="M15 12a3 3 0 11-6 0 3 3 0 016 0z"
                            />
                          </svg>
                          View
                        </button>
                        <button
                          onClick={() => handleDownload(report)}
                          disabled={loadingId === report.id}
                          className="flex items-center gap-1 rounded px-2 py-1 text-xs text-content-secondary transition-colors hover:bg-white/[0.04] hover:text-content disabled:opacity-50"
                          title="Download HTML file"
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
                              d="M3 16.5v2.25A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75V16.5M16.5 12L12 16.5m0 0L7.5 12m4.5 4.5V3"
                            />
                          </svg>
                          Download
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Pagination */}
          {totalPages > 1 && (
            <div className="mt-4 flex items-center justify-between border-t border-border/40 pt-3">
              <p className="text-xs text-content-muted">
                Page {data?.page ?? page} of {totalPages} ({data?.total ?? 0} reports)
              </p>
              <div className="flex items-center gap-1">
                <button
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  disabled={page <= 1}
                  className="rounded px-2.5 py-1 text-xs text-content-secondary transition-colors hover:bg-white/[0.04] hover:text-content disabled:opacity-30 disabled:cursor-not-allowed"
                >
                  Previous
                </button>
                <button
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  disabled={page >= totalPages}
                  className="rounded px-2.5 py-1 text-xs text-content-secondary transition-colors hover:bg-white/[0.04] hover:text-content disabled:opacity-30 disabled:cursor-not-allowed"
                >
                  Next
                </button>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
