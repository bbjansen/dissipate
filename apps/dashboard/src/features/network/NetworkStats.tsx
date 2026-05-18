interface Props {
  nodeCount: number
  edgeCount: number
  avgWeight?: number
  clusterCount?: number
}

function StatCell({
  label,
  value,
  color = 'text-white',
}: {
  label: string
  value: string
  color?: string
}) {
  return (
    <div className="flex flex-col items-center gap-0.5 px-3 first:pl-0 last:pr-0">
      <span className={`text-sm font-semibold tabular-nums ${color}`}>
        {value}
      </span>
      <span className="text-[10px] uppercase tracking-wider text-gray-500">
        {label}
      </span>
    </div>
  )
}

export function NetworkStats({
  nodeCount,
  edgeCount,
  avgWeight,
  clusterCount,
}: Props) {
  return (
    <div className="rounded-lg border border-gray-700/30 bg-gray-900/70 px-4 py-2.5 backdrop-blur-md">
      <div className="flex items-center divide-x divide-gray-700/40">
        <StatCell
          label="Nodes"
          value={nodeCount.toLocaleString()}
          color="text-cyan-400"
        />
        <StatCell
          label="Edges"
          value={edgeCount.toLocaleString()}
          color="text-cyan-400"
        />
        {avgWeight !== undefined && (
          <StatCell
            label="Avg Weight"
            value={avgWeight!.toFixed(2)}
            color="text-amber-400"
          />
        )}
        {clusterCount !== undefined && (
          <StatCell
            label="Clusters"
            value={clusterCount!.toLocaleString()}
            color="text-emerald-400"
          />
        )}
      </div>
    </div>
  )
}
