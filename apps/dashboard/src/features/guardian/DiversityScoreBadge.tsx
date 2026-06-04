interface Props {
  score: number;
}

export function DiversityScoreBadge({ score }: Props) {
  const pct = Math.round(score * 100);
  const color = pct >= 70 ? 'text-green-400' : pct >= 40 ? 'text-yellow-400' : 'text-red-400';
  return (
    <div className="flex items-center gap-2 text-xs">
      <span className="text-content-secondary">Panel diversity:</span>
      <span className={`font-mono font-semibold ${color}`}>{pct}%</span>
    </div>
  );
}
