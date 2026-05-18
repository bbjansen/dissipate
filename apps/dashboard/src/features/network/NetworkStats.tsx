interface Props {
  nodeCount: number
  edgeCount: number
}

export function NetworkStats({ nodeCount, edgeCount }: Props) {
  return (
    <div className="rounded-lg bg-gray-900/80 px-3 py-2 backdrop-blur-sm">
      <p className="text-sm tabular-nums text-gray-300">
        <span className="font-semibold text-white">{nodeCount.toLocaleString()}</span> nodes,{' '}
        <span className="font-semibold text-white">{edgeCount.toLocaleString()}</span> edges
      </p>
    </div>
  )
}
