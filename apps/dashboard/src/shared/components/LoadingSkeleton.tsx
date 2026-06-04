interface Props {
  count?: number;
  className?: string;
}

export function LoadingSkeleton({ count = 3, className = 'h-16' }: Props) {
  return (
    <div className="space-y-3">
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className={`animate-pulse rounded-lg bg-surface-card-hover ${className}`} />
      ))}
    </div>
  );
}
