'use client'

import { useRouter } from 'next/navigation'
import { useCallback, useState } from 'react'
import { ExecutiveSummaryReport } from '@/features/reports/ExecutiveSummaryReport'
import { AccountRiskReport } from '@/features/reports/AccountRiskReport'

interface ReportTemplate {
  id: string
  title: string
  description: string
  icon: string
  available: boolean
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
    id: 'campaign-detail',
    title: 'Campaign Detail Report',
    description:
      'Deep dive on a single campaign: coordination breakdown, detection signals, narratives, related campaigns, and investigation notes.',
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
    id: 'network-analysis',
    title: 'Network Analysis',
    description:
      'Graph statistics, cluster analysis, top edges by weight, coordination patterns, and network density metrics.',
    icon: 'M13.828 10.172a4 4 0 00-5.656 0l-4 4a4 4 0 105.656 5.656l1.102-1.101m-.758-4.899a4 4 0 005.656 0l4-4a4 4 0 00-5.656-5.656l-1.1 1.1',
    available: false,
  },
  {
    id: 'alert-summary',
    title: 'Alert Summary',
    description:
      'Alert volume by severity, acknowledgment rate, response times, and top alert types over configurable time windows.',
    icon: 'M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9',
    available: false,
  },
  {
    id: 'compliance-audit',
    title: 'Compliance Audit',
    description:
      'All analyst actions from the audit log, state transitions, evidence chain, and full activity timeline for regulatory compliance.',
    icon: 'M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z',
    available: false,
  },
]

export default function ReportsPage() {
  const router = useRouter()
  const [generating, setGenerating] = useState<string | null>(null)

  const handleGenerate = useCallback(
    (templateId: string) => {
      if (templateId === 'campaign-detail') {
        router.push('/campaigns')
        return
      }
      setGenerating(templateId)
    },
    [router],
  )

  const handleClose = useCallback(() => {
    setGenerating(null)
  }, [])

  return (
    <div className="flex flex-col gap-6 p-6 min-h-screen">
      {/* Header */}
      <div>
        <h1 className="text-xl font-bold text-white">Report Templates</h1>
        <p className="text-xs text-gray-500 mt-0.5">
          Pre-built compliance and intelligence reports for CISOs, auditors, and
          cross-functional leaders
        </p>
      </div>

      {/* Template Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {TEMPLATES.map((template) => (
          <div
            key={template.id}
            className={`group relative flex flex-col rounded-xl border transition-all duration-200 ${
              template.available
                ? 'border-gray-800/60 bg-gray-900/50 hover:border-gray-700 hover:bg-gray-900/80'
                : 'border-gray-800/30 bg-gray-950/50 opacity-60'
            }`}
          >
            <div className="flex flex-col gap-3 p-5 flex-1">
              {/* Icon + Title */}
              <div className="flex items-start gap-3">
                <div
                  className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border ${
                    template.available
                      ? 'bg-cyan-500/10 border-cyan-500/20'
                      : 'bg-gray-800/40 border-gray-700/30'
                  }`}
                >
                  <svg
                    className={`h-5 w-5 ${template.available ? 'text-cyan-400' : 'text-gray-500'}`}
                    fill="none"
                    viewBox="0 0 24 24"
                    stroke="currentColor"
                    strokeWidth={1.5}
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      d={template.icon}
                    />
                  </svg>
                </div>
                <div className="flex-1 min-w-0">
                  <h2 className="text-sm font-semibold text-gray-100">
                    {template.title}
                  </h2>
                  {!template.available && (
                    <span className="inline-block mt-1 text-[10px] font-medium tracking-wider text-gray-500 uppercase">
                      Coming Soon
                    </span>
                  )}
                </div>
              </div>

              {/* Description */}
              <p className="text-xs leading-relaxed text-gray-400">
                {template.description}
              </p>
            </div>

            {/* Action */}
            <div className="border-t border-gray-800/40 px-5 py-3">
              <button
                onClick={() => handleGenerate(template.id)}
                disabled={!template.available}
                className={`flex w-full items-center justify-center gap-2 rounded-lg px-3 py-2 text-xs font-medium transition-all duration-200 ${
                  template.available
                    ? 'bg-cyan-500/10 text-cyan-400 border border-cyan-500/20 hover:bg-cyan-500/20 hover:border-cyan-500/30'
                    : 'bg-gray-800/30 text-gray-600 border border-gray-800/40 cursor-not-allowed'
                }`}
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
                {template.id === 'campaign-detail'
                  ? 'Select Campaign'
                  : 'Generate'}
              </button>
            </div>
          </div>
        ))}
      </div>

      {/* Report Generators (rendered when active) */}
      {generating === 'executive-summary' && (
        <ExecutiveSummaryReport onClose={handleClose} />
      )}
      {generating === 'account-risk' && (
        <AccountRiskReport onClose={handleClose} />
      )}
    </div>
  )
}
