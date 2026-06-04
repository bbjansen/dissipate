/* eslint-disable jsx-a11y/label-has-associated-control -- TODO: sub-project D, ref docs/audits/2026-06-04-monorepo-refactor-gap-audit.md */
'use client';

import { useState } from 'react';

interface WatchlistItemFormProps {
  onSubmit: (data: {
    item_type: string;
    item_value: string;
    label?: string;
    track_sentiment?: boolean;
    volume_threshold?: number;
    min_severity?: string;
  }) => void;
  onCancel: () => void;
  isSubmitting?: boolean;
  initialValues?: {
    item_type?: string;
    item_value?: string;
    label?: string;
    track_sentiment?: boolean;
    volume_threshold?: number;
    min_severity?: string;
  };
}

export function WatchlistItemForm({
  onSubmit,
  onCancel,
  isSubmitting = false,
  initialValues,
}: WatchlistItemFormProps) {
  const [itemType, setItemType] = useState(initialValues?.item_type ?? 'hashtag');
  const [itemValue, setItemValue] = useState(initialValues?.item_value ?? '');
  const [label, setLabel] = useState(initialValues?.label ?? '');
  const [trackSentiment, setTrackSentiment] = useState(initialValues?.track_sentiment ?? false);
  const [volumeThreshold, setVolumeThreshold] = useState(initialValues?.volume_threshold ?? 3.0);
  const [minSeverity, setMinSeverity] = useState(initialValues?.min_severity ?? 'medium');

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!itemValue.trim()) return;

    onSubmit({
      item_type: itemType,
      item_value: itemValue.trim(),
      label: label.trim() || undefined,
      track_sentiment: trackSentiment,
      volume_threshold: volumeThreshold,
      min_severity: minSeverity,
    });
  }

  const inputClass =
    'w-full rounded-md border border-[var(--border-primary)] bg-[var(--bg-card)] px-2.5 py-1.5 text-xs text-[var(--text-primary)] focus:outline-none focus:ring-1 focus:ring-blue-500/50';

  return (
    <form
      onSubmit={handleSubmit}
      className="space-y-3 p-3 rounded-lg border border-blue-500/20 bg-blue-500/[0.03]"
    >
      <div className="grid grid-cols-2 gap-3">
        {/* Item Type */}
        <div>
          <label className="text-[10px] text-[var(--text-muted)] uppercase tracking-wider block mb-1">
            Type
          </label>
          <select
            value={itemType}
            onChange={(e) => setItemType(e.target.value)}
            className={inputClass}
          >
            <option value="hashtag">Hashtag</option>
            <option value="keyword">Keyword</option>
            <option value="account">Account</option>
          </select>
        </div>

        {/* Min Severity */}
        <div>
          <label className="text-[10px] text-[var(--text-muted)] uppercase tracking-wider block mb-1">
            Min Severity
          </label>
          <select
            value={minSeverity}
            onChange={(e) => setMinSeverity(e.target.value)}
            className={inputClass}
          >
            <option value="low">Low</option>
            <option value="medium">Medium</option>
            <option value="high">High</option>
            <option value="critical">Critical</option>
          </select>
        </div>
      </div>

      {/* Value */}
      <div>
        <label className="text-[10px] text-[var(--text-muted)] uppercase tracking-wider block mb-1">
          Value
        </label>
        <input
          type="text"
          value={itemValue}
          onChange={(e) => setItemValue(e.target.value)}
          placeholder={
            itemType === 'hashtag' ? '#example' : itemType === 'account' ? '@username' : 'keyword'
          }
          className={inputClass}
          required
        />
      </div>

      {/* Label */}
      <div>
        <label className="text-[10px] text-[var(--text-muted)] uppercase tracking-wider block mb-1">
          Label (optional)
        </label>
        <input
          type="text"
          value={label}
          onChange={(e) => setLabel(e.target.value)}
          placeholder="Descriptive label"
          className={inputClass}
        />
      </div>

      <div className="grid grid-cols-2 gap-3">
        {/* Volume Threshold */}
        <div>
          <label className="text-[10px] text-[var(--text-muted)] uppercase tracking-wider block mb-1">
            Volume Threshold ({volumeThreshold.toFixed(1)}&sigma;)
          </label>
          <input
            type="range"
            min="1.0"
            max="5.0"
            step="0.5"
            value={volumeThreshold}
            onChange={(e) => setVolumeThreshold(parseFloat(e.target.value))}
            className="w-full h-1.5 rounded-full appearance-none bg-[var(--bg-subtle)] accent-blue-500"
          />
        </div>

        {/* Track Sentiment */}
        <div className="flex items-center gap-2 pt-4">
          <button
            type="button"
            onClick={() => setTrackSentiment(!trackSentiment)}
            className={`relative inline-flex h-5 w-9 items-center rounded-full transition-colors ${
              trackSentiment ? 'bg-blue-500' : 'bg-[var(--bg-subtle)]'
            }`}
          >
            <span
              className={`inline-block h-3.5 w-3.5 rounded-full bg-white transition-transform ${
                trackSentiment ? 'translate-x-4' : 'translate-x-0.5'
              }`}
            />
          </button>
          <span className="text-[10px] text-[var(--text-secondary)]">Track Sentiment</span>
        </div>
      </div>

      {/* Actions */}
      <div className="flex justify-end gap-2 pt-1">
        <button
          type="button"
          onClick={onCancel}
          className="rounded-md px-3 py-1.5 text-[10px] font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors"
        >
          Cancel
        </button>
        <button
          type="submit"
          disabled={isSubmitting || !itemValue.trim()}
          className="rounded-md bg-blue-500 px-3 py-1.5 text-[10px] font-bold text-white hover:bg-blue-400 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
        >
          {isSubmitting ? 'Saving...' : 'Save'}
        </button>
      </div>
    </form>
  );
}
