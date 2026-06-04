'use client';

import { useSocket } from '@/shared/hooks/use-socket.hook';

const STATUS_CONFIG = {
  connected: {
    dotColor: 'bg-emerald-400',
    ringColor: 'ring-emerald-400/30',
    textColor: 'text-emerald-400',
    bgColor: 'bg-emerald-500/5',
    borderColor: 'border-emerald-500/20',
    label: 'LIVE',
    animate: false,
  },
  connecting: {
    dotColor: 'bg-amber-400',
    ringColor: 'ring-amber-400/30',
    textColor: 'text-amber-400',
    bgColor: 'bg-amber-500/5',
    borderColor: 'border-amber-500/20',
    label: 'SYNC',
    animate: true,
  },
  disconnected: {
    dotColor: 'bg-red-400',
    ringColor: 'ring-red-400/30',
    textColor: 'text-red-400',
    bgColor: 'bg-red-500/5',
    borderColor: 'border-red-500/20',
    label: 'OFFLINE',
    animate: false,
  },
} as const;

export function ConnectionStatusIndicator() {
  const { status } = useSocket();
  const config = STATUS_CONFIG[status];

  return (
    <div
      className={`flex items-center gap-2 rounded-md border px-2.5 py-1.5 transition-all duration-300 ${config.bgColor} ${config.borderColor}`}
      title={`WebSocket: ${status}`}
    >
      <span className="relative flex h-2 w-2">
        {config.animate && (
          <span
            className={`absolute inline-flex h-full w-full animate-ping rounded-full opacity-50 ${config.dotColor}`}
          />
        )}
        <span
          className={`relative inline-flex h-2 w-2 rounded-full ring-2 ${config.dotColor} ${config.ringColor}`}
        />
      </span>
      <span className={`text-[10px] font-mono font-bold tracking-widest ${config.textColor}`}>
        {config.label}
      </span>
    </div>
  );
}
