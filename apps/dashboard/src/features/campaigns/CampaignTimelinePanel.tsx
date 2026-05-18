import {
  ComposedChart, Bar, Line, XAxis, YAxis, Tooltip, ReferenceLine,
  ResponsiveContainer, Legend,
} from 'recharts'

interface TimelinePoint {
  timestamp: string
  observation_count: number
  coordination_score: number
}

interface Props {
  data: TimelinePoint[]
  peakActivity: string
  firstObserved: string
  lastObserved: string
  onTimePointClick?: (timestamp: string) => void
}

function formatTick(ts: string): string {
  const d = new Date(ts)
  return `${d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })} ${d.getHours()}:00`
}

export function CampaignTimelinePanel({
  data, peakActivity, firstObserved, lastObserved, onTimePointClick,
}: Props) {
  return (
    <section aria-label="Activity timeline" className="rounded-lg bg-gray-900 p-5">
      <h3 className="mb-3 text-sm font-semibold uppercase tracking-wide text-gray-400">
        Activity Timeline
      </h3>
      <ResponsiveContainer width="100%" height={200}>
        <ComposedChart data={data} onClick={e => {
          if (e?.activePayload?.[0]?.payload?.timestamp && onTimePointClick) {
            onTimePointClick(e.activePayload[0].payload.timestamp)
          }
        }}>
          <XAxis dataKey="timestamp" tick={{ fontSize: 10, fill: '#9ca3af' }} tickFormatter={formatTick} />
          <YAxis yAxisId="left" tick={{ fontSize: 10, fill: '#9ca3af' }} />
          <YAxis yAxisId="right" orientation="right" domain={[0, 1]} tick={{ fontSize: 10, fill: '#9ca3af' }} />
          <Tooltip contentStyle={{ background: '#1f2937', border: 'none', color: '#f9fafb' }} />
          <Legend />
          <Bar yAxisId="left" dataKey="observation_count" fill="#3b82f6" name="Observations" />
          <Line yAxisId="right" type="monotone" dataKey="coordination_score" stroke="#f59e0b" name="Coord. score" dot={false} />
          <ReferenceLine yAxisId="left" x={peakActivity} stroke="#ef4444" label={{ value: 'Peak', fill: '#ef4444', fontSize: 10 }} />
          <ReferenceLine yAxisId="left" x={firstObserved} stroke="#22c55e" label={{ value: 'First', fill: '#22c55e', fontSize: 10 }} />
          <ReferenceLine yAxisId="left" x={lastObserved} stroke="#6b7280" label={{ value: 'Last', fill: '#6b7280', fontSize: 10 }} />
        </ComposedChart>
      </ResponsiveContainer>
    </section>
  )
}
