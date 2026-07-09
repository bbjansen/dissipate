/* eslint-disable max-lines -- TODO: sub-project D, ref docs/audits/2026-06-04-monorepo-refactor-gap-audit.md */
'use client';

import { useRouter } from 'next/navigation';
import { AuthGate } from '@/shared/components/auth-gate';
import { useCallback, useState } from 'react';
import { PageHeader } from '@/shared/components/page-header';
import { ExecutiveSummaryReport } from '@/features/reports/executive-summary-report';
import { AccountRiskReport } from '@/features/reports/account-risk-report';
import { useGeneratedReports, useGenerateReport } from '@/features/reports/hooks/use-reports';

/** Report types generated server-side via POST /reports/generate. */
const SERVER_GENERATED = new Set([
  'threat-intel-brief',
  'entity-network',
  'demographic-analysis',
  'network-analysis',
  'compliance-audit',
]);

interface ReportTemplate {
  id: string;
  title: string;
  description: string;
  icon: string;
  available: boolean;
}

const TEMPLATES: ReportTemplate[] = [
  {
    id: 'executive-summary',
    title: 'Executive Summary',
    description:
      'High-level overview for CISOs: total campaigns detected, threat level distribution, top coordination types, platform breakdown, and 7-day trend.',
    icon: 'M9 17v-2m3 2v-4m3 4v-6m2 10H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z',
    available: true,
  },
  {
    id: 'threat-intel-brief',
    title: 'Threat Intelligence Brief',
    description:
      'Top threats, actors, and tactics this week. Summarizes active threat actors, emerging narratives, and coordination patterns across monitored platforms.',
    icon: 'M3.75 13.5l10.5-11.25L12 10.5h8.25L9.75 21.75 12 13.5H3.75z',
    available: true,
  },
  {
    id: 'entity-network',
    title: 'Entity Network Report',
    description:
      'Top entities, co-occurrences, and linked campaigns. Maps entity relationships and highlights clusters of coordinated activity across the network graph.',
    icon: 'M7.5 21L3 16.5m0 0L7.5 12M3 16.5h13.5m0-13.5L21 7.5m0 0L16.5 12M21 7.5H7.5',
    available: true,
  },
  {
    id: 'campaign-detail',
    title: 'Campaign Dossier',
    description:
      'Deep dive on a specific campaign: coordination breakdown, detection signals, narratives, related campaigns, and investigation notes.',
    icon: 'M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-3 7h3m-3 4h3m-6-4h.01M9 16h.01',
    available: true,
  },
  {
    id: 'account-risk',
    title: 'Account Risk Assessment',
    description:
      'High-risk accounts list with automation and coordination scores, behavioral indicators, risk classification, and campaign associations.',
    icon: 'M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z',
    available: true,
  },
  {
    id: 'demographic-analysis',
    title: 'Demographic Analysis',
    description:
      'Author profiling breakdown: age range distributions, gender signal analysis, geographic clustering, and subculture indicators across observed accounts.',
    icon: 'M15 19.128a9.38 9.38 0 002.625.372 9.337 9.337 0 004.121-.952 4.125 4.125 0 00-7.533-2.493M15 19.128v-.003c0-1.113-.285-2.16-.786-3.07M15 19.128v.106A12.318 12.318 0 018.624 21c-2.331 0-4.512-.645-6.374-1.766l-.001-.109a6.375 6.375 0 0111.964-3.07M12 6.375a3.375 3.375 0 11-6.75 0 3.375 3.375 0 016.75 0zm8.25 2.25a2.625 2.625 0 11-5.25 0 2.625 2.625 0 015.25 0z',
    available: true,
  },
  {
    id: 'network-analysis',
    title: 'Network Analysis',
    description:
      'Graph statistics, cluster analysis, top edges by weight, coordination patterns, and network density metrics.',
    icon: 'M13.828 10.172a4 4 0 00-5.656 0l-4 4a4 4 0 105.656 5.656l1.102-1.101m-.758-4.899a4 4 0 005.656 0l4-4a4 4 0 00-5.656-5.656l-1.1 1.1',
    available: true,
  },
  {
    id: 'compliance-audit',
    title: 'Compliance Audit',
    description:
      'All analyst actions from the audit log, state transitions, evidence chain, and full activity timeline for regulatory compliance.',
    icon: 'M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z',
    available: true,
  },
];

function formatRelativeTime(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime();
  const mins = Math.floor(diff / 60_000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  return `${days}d ago`;
}

export default function ReportsPage() {
  const router = useRouter();
  const [generating, setGenerating] = useState<string | null>(null);
  const { data: reportsData } = useGeneratedReports({ page: 1, limit: 1 });
  const generateReport = useGenerateReport();

  const totalGenerated = reportsData?.total ?? 0;
  const lastReport = reportsData?.items?.[0];

  const handleGenerate = useCallback(
    (templateId: string) => {
      if (templateId === 'campaign-detail') {
        router.push('/campaigns');
        return;
      }
      // Server-side aggregation reports persist to the library; the
      // client-side (executive-summary / account-risk) generators render
      // a printable document in-browser instead.
      if (SERVER_GENERATED.has(templateId)) {
        generateReport.mutate({ type: templateId });
        return;
      }
      setGenerating(templateId);
    },
    [router, generateReport]
  );

  const handleClose = useCallback(() => {
    setGenerating(null);
  }, []);

  return (
    <AuthGate feature="Reports" preview="Generate pre-built intelligence and compliance reports">
      <div className="flex flex-col min-h-screen">
        <PageHeader
          title="Report Templates"
          subtitle="Pre-built compliance and intelligence reports for CISOs, auditors, and cross-functional leaders"
        />

        <div className="flex flex-col gap-6 p-6">
          {/* Quick Stats Bar */}
          <div className="flex flex-wrap items-center gap-4">
            <div className="flex items-center gap-2 rounded-lg border border-border/60 bg-white/[0.02] px-4 py-2">
              <svg
                className="h-3.5 w-3.5 text-content-secondary"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
                strokeWidth={1.5}
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M19.5 14.25v-2.625a3.375 3.375 0 00-3.375-3.375h-1.5A1.125 1.125 0 0113.5 7.125v-1.5a3.375 3.375 0 00-3.375-3.375H8.25m2.25 0H5.625c-.621 0-1.125.504-1.125 1.125v17.25c0 .621.504 1.125 1.125 1.125h12.75c.621 0 1.125-.504 1.125-1.125V11.25a9 9 0 00-9-9z"
                />
              </svg>
              <span className="text-[10px] uppercase tracking-widest text-content-muted">
                Reports Generated
              </span>
              <span className="font-mono text-xs tabular-nums text-content">{totalGenerated}</span>
            </div>
            <div className="flex items-center gap-2 rounded-lg border border-border/60 bg-white/[0.02] px-4 py-2">
              <svg
                className="h-3.5 w-3.5 text-content-secondary"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
                strokeWidth={1.5}
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M12 6v6h4.5m4.5 0a9 9 0 11-18 0 9 9 0 0118 0z"
                />
              </svg>
              <span className="text-[10px] uppercase tracking-widest text-content-muted">
                Last Report
              </span>
              <span className="font-mono text-xs tabular-nums text-content">
                {lastReport ? formatRelativeTime(lastReport.created_at) : '--'}
              </span>
            </div>
          </div>

          {/* Template Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {TEMPLATES.map((template) => (
              <div
                key={template.id}
                className={`group relative flex flex-col rounded-xl border transition-all duration-200 ${
                  template.available
                    ? 'border-border/60 bg-white/[0.02] hover:border-border hover:bg-white/[0.04]'
                    : 'border-border/30 bg-white/[0.01] opacity-60'
                }`}
              >
                <div className="flex flex-col gap-3 p-5 flex-1">
                  {/* Icon + Title */}
                  <div className="flex items-start gap-3">
                    <div
                      className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border ${
                        template.available
                          ? 'bg-cyan-500/10 border-cyan-500/20'
                          : 'bg-gray-800/40 border-border/30'
                      }`}
                    >
                      <svg
                        className={`h-5 w-5 ${template.available ? 'text-cyan-400' : 'text-content-muted'}`}
                        fill="none"
                        viewBox="0 0 24 24"
                        stroke="currentColor"
                        strokeWidth={1.5}
                      >
                        <path strokeLinecap="round" strokeLinejoin="round" d={template.icon} />
                      </svg>
                    </div>
                    <div className="flex-1 min-w-0">
                      <h2 className="text-xs font-semibold text-content">{template.title}</h2>
                      {!template.available && (
                        <span className="inline-block mt-1 text-[10px] font-medium tracking-wider text-content-muted uppercase">
                          Coming Soon
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Description */}
                  <p className="text-xs leading-relaxed text-content-secondary">
                    {template.description}
                  </p>
                </div>

                {/* Action */}
                <div className="border-t border-border/40 px-5 py-3">
                  {(() => {
                    const isPending =
                      generateReport.isPending && generateReport.variables?.type === template.id;
                    return (
                      <button
                        onClick={() => handleGenerate(template.id)}
                        disabled={!template.available || isPending}
                        className={`flex w-full items-center justify-center gap-2 rounded-lg px-3 py-1.5 text-xs font-medium transition-all duration-200 ${
                          template.available
                            ? 'bg-cyan-600/80 text-content hover:bg-cyan-500/80 disabled:opacity-60'
                            : 'bg-gray-800/30 text-content-muted border border-border/40 cursor-not-allowed'
                        }`}
                      >
                        <svg
                          className={`h-3.5 w-3.5 ${isPending ? 'animate-spin' : ''}`}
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
                        {template.id === 'campaign-detail'
                          ? 'Select Campaign'
                          : isPending
                            ? 'Generating…'
                            : 'Generate'}
                      </button>
                    );
                  })()}
                </div>
              </div>
            ))}
          </div>

          {/* Report Generators (rendered when active) */}
          {generating === 'executive-summary' && <ExecutiveSummaryReport onClose={handleClose} />}
          {generating === 'account-risk' && <AccountRiskReport onClose={handleClose} />}
        </div>
      </div>
    </AuthGate>
  );
}
