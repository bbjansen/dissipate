export function RecusalNotice() {
  return (
    <div
      role="alert"
      className="rounded-lg border border-yellow-700 bg-yellow-950 p-4 text-xs text-yellow-300"
    >
      <strong>Recused:</strong> You contributed observations to this campaign and cannot review it.
      This is enforced programmatically and cannot be waived.
    </div>
  );
}
