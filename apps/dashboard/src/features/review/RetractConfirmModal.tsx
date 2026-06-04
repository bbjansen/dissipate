/* eslint-disable jsx-a11y/label-has-associated-control -- TODO: sub-project D, ref docs/audits/2026-06-04-monorepo-refactor-gap-audit.md */
import { useState } from 'react';

interface Props {
  onConfirm: () => void;
  onCancel: () => void;
}

export function RetractConfirmModal({ onConfirm, onCancel }: Props) {
  const [typed, setTyped] = useState('');
  const confirmed = typed === 'RETRACT';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Confirm retraction"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70"
    >
      <div className="w-full max-w-md rounded-xl bg-surface-secondary p-6 shadow-2xl space-y-4">
        <h2 className="text-lg font-bold text-red-400">Confirm Retraction</h2>
        <p className="text-xs text-content">
          Retraction permanently records that this campaign was incorrectly detected. All API
          subscribers who received data for this campaign will be notified within 48 hours. This
          campaign will be tombstoned at its evidence permalink. This action cannot be undone
          without staff intervention.
        </p>
        <div className="space-y-1">
          <label className="text-xs text-content-secondary">
            Type <strong className="text-content">RETRACT</strong> to confirm
          </label>
          <input
            type="text"
            value={typed}
            onChange={(e) => setTyped(e.target.value)}
            className="w-full rounded-lg bg-gray-800 px-3 py-2 font-mono text-content focus:outline-none focus:ring-2 focus:ring-red-500"
          />
        </div>
        <div className="flex gap-3 justify-end">
          <button
            onClick={onCancel}
            className="rounded-lg px-4 py-2 text-xs text-content-secondary hover:text-content"
          >
            Cancel
          </button>
          <button
            onClick={onConfirm}
            disabled={!confirmed}
            className="rounded-lg bg-red-600 px-4 py-2 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-40"
          >
            Confirm Retraction
          </button>
        </div>
      </div>
    </div>
  );
}
