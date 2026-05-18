'use client'

import { useSocket } from '@/shared/hooks/useSocket.hook'

const STATUS_CONFIG = {
  connected:    { color: 'bg-green-500', label: 'Connected' },
  connecting:   { color: 'bg-amber-500 animate-pulse', label: 'Connecting...' },
  disconnected: { color: 'bg-red-500', label: 'Disconnected' },
} as const

export function ConnectionStatusIndicator() {
  const { status } = useSocket()
  const config = STATUS_CONFIG[status]

  return (
    <div className="flex items-center gap-2" title={config.label}>
      <span className={`inline-block h-2 w-2 rounded-full ${config.color}`} />
      <span className="text-xs text-gray-500">{config.label}</span>
    </div>
  )
}
