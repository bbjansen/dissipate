'use client'

import { AreaChart, Area, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from 'recharts'
import { useThroughput } from './hooks/useStats'

export function ThroughputSparkline() {
  const { data, isLoading, isError } = useThroughput()

  if (isLoading) {
    return (
      <div className="rounded-xl bg-gray-900 border border-gray-800 p-5">
        <h2 className="text-sm font-medium text-gray-400 mb-4">Observations / Hour (24h)</h2>
        <div className="h-48 animate-pulse rounded bg-gray-800" />
      </div>
    )
  }

  if (isError) {
    return (
      <div className="rounded-xl bg-gray-900 border border-gray-800 p-5">
        <h2 className="text-sm font-medium text-gray-400 mb-4">Observations / Hour (24h)</h2>
        <p className="text-sm text-red-400">Failed to load throughput data.</p>
      </div>
    )
  }

  return (
    <div className="rounded-xl bg-gray-900 border border-gray-800 p-5">
      <h2 className="text-sm font-medium text-gray-400 mb-4">Observations / Hour (24h)</h2>
      <ResponsiveContainer width="100%" height={200}>
        <AreaChart data={data ?? []} margin={{ top: 4, right: 4, bottom: 0, left: 0 }}>
          <defs>
            <linearGradient id="throughputGradient" x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%" stopColor="#3b82f6" stopOpacity={0.3} />
              <stop offset="95%" stopColor="#3b82f6" stopOpacity={0} />
            </linearGradient>
          </defs>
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
          <Area
            type="monotone"
            dataKey="obs_count"
            stroke="#3b82f6"
            strokeWidth={2}
            fill="url(#throughputGradient)"
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  )
}
