interface Props {
  reason?: string;
}

export function EscalationBanner({ reason }: Props) {
  return (
    <div
      role="alert"
      className="rounded-lg border border-red-700 bg-red-950 p-4 text-xs text-red-300"
    >
      <strong>Escalated to Staff:</strong>{' '}
      {reason ?? 'This campaign requires staff review due to escalation criteria.'}
    </div>
  );
}
