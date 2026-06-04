interface Props {
  /** Confidence value in the 0.0 - 1.0 range */
  value: number;
}

export function ConfidenceBar({ value }: Props) {
  const clamped = Math.max(0, Math.min(1, value));
  const pct = Math.round(clamped * 100);
  const color = pct >= 70 ? 'bg-red-500' : pct >= 40 ? 'bg-amber-500' : 'bg-green-500';
  const textColor = pct >= 70 ? 'text-red-400' : pct >= 40 ? 'text-amber-400' : 'text-green-400';
  return (
    <div className="flex items-center gap-2">
      <div
        role="progressbar"
        aria-valuenow={pct}
        aria-valuemin={0}
        aria-valuemax={100}
        className="h-px w-24 overflow-hidden rounded-full bg-gray-800"
        style={{ height: '1.5px' }}
      >
        <div
          className={`h-full rounded-full transition-all duration-300 ${color}`}
          style={{ width: `${pct}%` }}
        />
      </div>
      <span className={`text-xs font-mono font-medium tabular-nums ${textColor}`}>{pct}%</span>
    </div>
  );
}
