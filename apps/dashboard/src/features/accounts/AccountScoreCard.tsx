'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { RadialBarChart, RadialBar, ResponsiveContainer } from 'recharts'
import clsx from 'clsx'
import type { Account } from './account.types'
import { getScoreTier, TIER_CONFIG, truncateHash, formatRelativeTime, getThreatLevel, THREAT_COLORS, PLATFORM_BADGES, getRiskSummary } from './account.types'

interface Props {
  account: Account
}

const TIER_DESCRIPTIONS: Record<string, string> = {
  watcher:  'Minimal risk signals. Account appears organic with no significant anomalies.',
  scout:    'Low-level anomalies detected. Some behavioral signals warrant monitoring.',
  hunter:   'Elevated risk indicators. Account shows patterns consistent with suspicious activity.',
  sentinel: 'High-risk account. Strong automation or coordination signals detected.',
  guardian: 'Critical threat level. Account exhibits definitive bot or coordinated behavior.',
}

interface GaugeProps {
  value: number
  label: string
  color: string
  bgColor: string
  trailColor: string
}

function ScoreGauge({ value, label, color, bgColor, trailColor }: GaugeProps) {
  const safeValue = Number.isFinite(value) ? value : 0
  const data = [{ value: safeValue * 100, fill: color }]
  const tier = safeValue >= 0.8 ? 'Critical' : safeValue >= 0.6 ? 'High' : safeValue >= 0.3 ? 'Moderate' : 'Low'
  const tierColor = safeValue >= 0.8 ? 'text-red-400' : safeValue >= 0.6 ? 'text-amber-400' : safeValue >= 0.3 ? 'text-yellow-400' : 'text-emerald-400'

  return (
    <div className={clsx('flex flex-col items-center rounded-xl border p-4', bgColor)}>
      <div className="relative h-40 w-40">
        <ResponsiveContainer width="100%" height="100%">
          <RadialBarChart
            innerRadius="65%"
            outerRadius="100%"
            data={data}
            startAngle={200}
            endAngle={-20}
            barSize={14}
          >
            <RadialBar background={{ fill: trailColor }} dataKey="value" cornerRadius={8} />
          </RadialBarChart>
        </ResponsiveContainer>
        <div className="absolute inset-0 flex flex-col items-center justify-center pt-2">
          <span className="font-mono text-3xl font-bold text-white">{safeValue.toFixed(2)}</span>
          <span className={clsx('mt-0.5 text-xs font-semibold', tierColor)}>{tier}</span>
        </div>
      </div>
      <span className="mt-2 text-xs font-medium text-gray-400">{label}</span>
    </div>
  )
}

function formatPlatformLabel(p: string): string {
  return p.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())
}

export function AccountScoreCard({ account }: Props) {
  const maxScore = Math.max(account.automation_score ?? 0, account.coordination_score ?? 0)
  const tier = getScoreTier(maxScore)
  const tierInfo = TIER_CONFIG[tier]
  const threat = getThreatLevel(account)
  const threatColors = THREAT_COLORS[threat]
  const badge = PLATFORM_BADGES[account.platform] ?? { bg: 'bg-gray-800', text: 'text-gray-300', dot: 'bg-gray-500' }
  const risk = getRiskSummary(account)

  return (
    <div className="space-y-4">
      {/* Header Card */}
      <div className={clsx('rounded-xl border bg-gray-900/80 p-6', threatColors.border)}>
        <div className="mb-5 flex items-start justify-between">
          <div>
            <h2 className="font-mono text-lg font-bold text-white">
              {truncateHash(account.pseudonym ?? account.platform_author_id)}
            </h2>
            <div className="mt-1.5 flex items-center gap-2">
              <span
                className={clsx(
                  'inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium',
                  badge.bg,
                  badge.text,
                )}
              >
                <span className={clsx('inline-block h-1.5 w-1.5 rounded-full', badge.dot)} />
                {formatPlatformLabel(account.platform)}
              </span>
              <span className="text-xs text-gray-600">/</span>
              <span className="font-mono text-xs text-gray-500" title={account.platform_author_id}>
                {account.platform_author_id}
              </span>
            </div>
          </div>
          <span
            className={clsx(
              'inline-flex rounded-full px-3 py-1 text-xs font-bold uppercase tracking-wider',
              tierInfo.cls,
            )}
          >
            {tierInfo.label}
          </span>
        </div>

        {/* Score Gauges */}
        <div className="grid grid-cols-2 gap-4">
          <ScoreGauge
            value={account.automation_score ?? 0}
            label="Automation Score"
            color="#ef4444"
            bgColor="border-red-500/10 bg-red-950/20"
            trailColor="#350a0a"
          />
          <ScoreGauge
            value={account.coordination_score ?? 0}
            label="Coordination Score"
            color="#06b6d4"
            bgColor="border-cyan-500/10 bg-cyan-950/20"
            trailColor="#042f2e"
          />
        </div>

        {/* Metadata Grid */}
        <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded-lg bg-gray-800/50 px-3 py-2">
            <span className="text-[10px] uppercase tracking-wider text-gray-500">Observations</span>
            <p className="mt-0.5 font-mono text-sm font-semibold text-white">{account.observation_count.toLocaleString()}</p>
          </div>
          <div className="rounded-lg bg-gray-800/50 px-3 py-2">
            <span className="text-[10px] uppercase tracking-wider text-gray-500">Bot Score</span>
            <p className="mt-0.5 font-mono text-sm font-semibold text-white">{(Number.isFinite(account.bot_score) ? account.bot_score : 0).toFixed(2)}</p>
          </div>
          <div className="rounded-lg bg-gray-800/50 px-3 py-2">
            <span className="text-[10px] uppercase tracking-wider text-gray-500">First Seen</span>
            <p className="mt-0.5 text-sm text-white">{formatRelativeTime(account.first_seen_at)}</p>
          </div>
          <div className="rounded-lg bg-gray-800/50 px-3 py-2">
            <span className="text-[10px] uppercase tracking-wider text-gray-500">Last Seen</span>
            <p className="mt-0.5 text-sm text-white">{formatRelativeTime(account.last_seen_at)}</p>
          </div>
        </div>
      </div>

      {/* Risk Assessment Summary */}
      <div className={clsx('rounded-xl border p-4', threatColors.border, 'bg-gray-900/60')}>
        <div className="flex items-center gap-2 mb-2">
          <div className={clsx('h-2 w-2 rounded-full', threatColors.bg)} />
          <h3 className="text-xs font-semibold uppercase tracking-wider text-gray-400">Risk Assessment</h3>
        </div>
        <div className="flex items-start gap-3">
          <div className={clsx(
            'rounded-lg px-3 py-1.5 text-sm font-bold',
            threat === 'critical' && 'bg-red-900/40 text-red-300',
            threat === 'elevated' && 'bg-amber-900/40 text-amber-300',
            threat === 'moderate' && 'bg-yellow-900/40 text-yellow-300',
            threat === 'low' && 'bg-emerald-900/40 text-emerald-300',
          )}>
            {risk.label}
          </div>
          <p className="text-sm leading-relaxed text-gray-400">{risk.description}</p>
        </div>
      </div>
    </div>
  )
}
