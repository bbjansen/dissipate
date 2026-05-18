'use client'

import {
  RadarChart, PolarGrid, PolarAngleAxis, Radar,
  ResponsiveContainer,
} from 'recharts'

interface Props {
  confidence: {
    structural: number | null
    temporal: number | null
    content: number | null
    behavioral: number | null
  }
}

export function ConfidenceRadarChart({ confidence }: Props) {
  const data = [
    { dimension: 'Structural', value: confidence.structural ?? 0 },
    { dimension: 'Temporal', value: confidence.temporal ?? 0 },
    { dimension: 'Content', value: confidence.content ?? 0 },
    { dimension: 'Behavioral', value: confidence.behavioral ?? 0 },
  ]

  return (
    <ResponsiveContainer width="100%" height={180}>
      <RadarChart cx="50%" cy="50%" outerRadius="70%" data={data}>
        <PolarGrid
          stroke="#374151"
          strokeDasharray="3 3"
        />
        <PolarAngleAxis
          dataKey="dimension"
          tick={{ fontSize: 11, fill: '#9ca3af' }}
        />
        <Radar
          name="Confidence"
          dataKey="value"
          stroke="#06b6d4"
          strokeWidth={2}
          fill="#06b6d4"
          fillOpacity={0.2}
          dot={{ r: 3, fill: '#06b6d4', stroke: '#0e1117', strokeWidth: 2 }}
          animationBegin={100}
          animationDuration={1000}
          animationEasing="ease-out"
        />
      </RadarChart>
    </ResponsiveContainer>
  )
}
