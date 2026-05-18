'use client'

import { RadialBarChart, RadialBar, ResponsiveContainer } from 'recharts'
import clsx from 'clsx'
import type { Account } from './account.types'
import { getScoreTier, TIER_CONFIG, truncateHash, formatRelativeTime } from './account.types'

interface Props {
  account: Account
}

interface GaugeProps {
  value: number
  label: string
  color: string
  bgColor: string
}

function ScoreGauge({ value, label, color, bgColor }: GaugeProps) {
  const data = [{ value: value * 100, fill: color }]

  return (
    <div className="flex flex-col items-center">
      <div className="relative h-32 w-32">
        <ResponsiveContainer width="100%" height="100%">
          <RadialBarChart
            innerRadius="70%"
            outerRadius="100%"
            data={data}
            startAngle={180}
            endAngle={0}
            barSize={10}
          >
            <RadialBar background={{ fill: bgColor }} dataKey="value" cornerRadius={5} />
          </RadialBarChart>
        </ResponsiveContainer>
        <div className="absolute inset-0 flex items-center justify-center pt-4">
          <span className="text-2xl font-bold text-white">{value.toFixed(2)}</span>
        </div>
      </div>
      <span className="mt-1 text-xs text-gray-400">{label}</span>
    </div>
  )
}

export function AccountScoreCard({ account }: Props) {
  const maxScore = Math.max(account.automation_score ?? 0, account.coordination_score ?? 0)
  const tier = getScoreTier(maxScore)
  const tierInfo = TIER_CONFIG[tier]

  return (
    <div className="rounded-lg border border-gray-800 bg-gray-900 p-6">
      <div className="mb-4 flex items-center justify-between">
        <h2 className="font-mono text-lg font-bold text-white">
          {truncateHash(account.pseudonym ?? account.platform_author_id)}
        </h2>
        <span
          className={clsx(
            'inline-flex rounded-full px-3 py-1 text-xs font-semibold',
            tierInfo.cls,
          )}
        >
          {tierInfo.label}
        </span>
      </div>

      <div className="flex justify-center gap-8">
        <ScoreGauge
          value={account.automation_score ?? 0}
          label="Automation Score"
          color="#ef4444"
          bgColor="#451a1a"
        />
        <ScoreGauge
          value={account.coordination_score ?? 0}
          label="Coordination Score"
          color="#3b82f6"
          bgColor="#1e2a4a"
        />
      </div>

      <div className="mt-6 grid grid-cols-2 gap-4 text-sm">
        <div>
          <span className="text-gray-500">Platform</span>
          <p className="text-white">{account.platform.replace('_', ' ')}</p>
        </div>
        <div>
          <span className="text-gray-500">Observations</span>
          <p className="text-white">{account.observation_count.toLocaleString()}</p>
        </div>
        <div>
          <span className="text-gray-500">First Seen</span>
          <p className="text-white">{formatRelativeTime(account.first_seen_at)}</p>
        </div>
        <div>
          <span className="text-gray-500">Last Seen</span>
          <p className="text-white">{formatRelativeTime(account.last_seen_at)}</p>
        </div>
      </div>
    </div>
  )
}
