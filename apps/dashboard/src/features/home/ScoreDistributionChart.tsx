'use client'

import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from 'recharts'
import { useScoreDistribution } from './hooks/useStats'

export function ScoreDistributionChart() {
  const { data, isLoading, isError } = useScoreDistribution()

  if (isLoading) {
    return (
      <div className="rounded-xl bg-gray-900 border border-gray-800 p-5">
        <h2 className="text-sm font-medium text-gray-400 mb-4">Automation Score Distribution</h2>
        <div className="h-48 animate-pulse rounded bg-gray-800" />
      </div>
    )
  }

  if (isError) {
    return (
      <div className="rounded-xl bg-gray-900 border border-gray-800 p-5">
        <h2 className="text-sm font-medium text-gray-400 mb-4">Automation Score Distribution</h2>
        <p className="text-sm text-red-400">Failed to load score distribution.</p>
      </div>
    )
  }

  return (
    <div className="rounded-xl bg-gray-900 border border-gray-800 p-5">
      <h2 className="text-sm font-medium text-gray-400 mb-4">Automation Score Distribution</h2>
      <ResponsiveContainer width="100%" height={200}>
        <BarChart data={data ?? []} margin={{ top: 4, right: 4, bottom: 0, left: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#1f2937" />
          <XAxis
            dataKey="bucket"
            tick={{ fill: '#6b7280', fontSize: 11 }}
            tickLine={false}
            axisLine={false}
          />
          <YAxis
            tick={{ fill: '#6b7280', fontSize: 11 }}
            tickLine={false}
            axisLine={false}
            width={40}
          />
          <Tooltip
            contentStyle={{
              backgroundColor: '#111827',
              border: '1px solid #374151',
              borderRadius: '0.5rem',
              color: '#f3f4f6',
              fontSize: '0.75rem',
            }}
          />
          <Bar
            dataKey="count"
            fill="#8b5cf6"
            radius={[4, 4, 0, 0]}
          />
        </BarChart>
      </ResponsiveContainer>
    </div>
  )
}
