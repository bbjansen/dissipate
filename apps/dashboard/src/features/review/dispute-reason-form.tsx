/* eslint-disable jsx-a11y/label-has-associated-control, react-hooks/incompatible-library -- TODO: sub-project D, ref docs/audits/2026-06-04-monorepo-refactor-gap-audit.md */
import { useForm } from 'react-hook-form';

const DISPUTE_REASONS = [
  { value: 'false_positive_organic', label: 'Organic behavior, not coordination' },
  { value: 'false_positive_satire', label: 'Satirical or parody content' },
  { value: 'insufficient_evidence', label: 'Evidence does not meet confidence threshold' },
  { value: 'data_quality', label: 'Collector errors in underlying observations' },
  { value: 'other', label: 'Other (explain below)' },
] as const;

export interface DisputeFormValues {
  dispute_reason: string;
  review_note: string;
  confidence_annotation: number;
}

interface Props {
  onSubmit: (values: DisputeFormValues) => void;
  onCancel: () => void;
}

export function DisputeReasonForm({ onSubmit, onCancel }: Props) {
  const {
    register,
    handleSubmit,
    watch,
    formState: { errors },
  } = useForm<DisputeFormValues>({
    defaultValues: { dispute_reason: '', review_note: '', confidence_annotation: 0.5 },
  });
  const reason = watch('dispute_reason');

  return (
    <form
      onSubmit={handleSubmit(onSubmit)}
      className="space-y-4 rounded-lg bg-surface-secondary p-4"
    >
      <h3 className="text-xs font-semibold text-content-secondary uppercase tracking-wide">
        Dispute Reason
      </h3>
      <div className="space-y-1">
        <label className="text-xs text-content">Reason</label>
        <select
          {...register('dispute_reason', { required: 'Select a reason' })}
          className="w-full rounded bg-gray-800 px-3 py-2 text-content"
        >
          <option value="">Select…</option>
          {DISPUTE_REASONS.map((r) => (
            <option key={r.value} value={r.value}>
              {r.label}
            </option>
          ))}
        </select>
        {errors.dispute_reason && (
          <p className="text-xs text-red-400">{errors.dispute_reason.message}</p>
        )}
      </div>
      <div className="space-y-1">
        <label className="text-xs text-content">
          Notes {reason === 'other' && <span className="text-red-400">*</span>}
        </label>
        <textarea
          {...register('review_note', {
            maxLength: { value: 1000, message: 'Max 1,000 characters' },
          })}
          rows={3}
          className="w-full rounded bg-gray-800 px-3 py-2 text-content"
        />
      </div>
      <div className="space-y-1">
        <label className="text-xs text-content">Confidence annotation</label>
        <input
          type="range"
          min={0}
          max={1}
          step={0.01}
          {...register('confidence_annotation', { valueAsNumber: true })}
          className="w-full"
        />
      </div>
      <div className="flex gap-3 justify-end">
        <button
          type="button"
          onClick={onCancel}
          className="text-sm text-content-secondary hover:text-content"
        >
          Cancel
        </button>
        <button
          type="submit"
          className="rounded bg-orange-600 px-4 py-2 text-sm font-semibold text-content hover:bg-orange-700"
        >
          Submit Dispute
        </button>
      </div>
    </form>
  );
}
