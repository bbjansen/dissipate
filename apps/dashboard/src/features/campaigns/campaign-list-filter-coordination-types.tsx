'use client';

import { EDGE_COLOR_MAP, EDGE_LABEL_MAP } from '@/features/network/network.constants';
import { COORDINATION_TYPES } from './campaign-list-filters.constants';

interface CoordinationTypesFilterGroupProps {
  selected: string[];
  onToggle: (edgeType: string) => void;
}

export function CoordinationTypesFilterGroup({
  selected,
  onToggle,
}: CoordinationTypesFilterGroupProps) {
  return (
    <div>
      <p className="mb-2 text-xs font-medium uppercase tracking-wider text-content-muted">
        Coordination Type
      </p>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {COORDINATION_TYPES.map((edgeType) => {
          const isChecked = selected.includes(edgeType);
          const color = EDGE_COLOR_MAP[edgeType];
          return (
            <label
              key={edgeType}
              className={`flex cursor-pointer items-center gap-2 rounded-md border px-3 py-2 text-xs font-medium transition-all ${
                isChecked
                  ? 'border-gray-600 bg-gray-800/80 text-content'
                  : 'border-border text-content-muted hover:border-border hover:text-white-secondary'
              }`}
            >
              <input
                type="checkbox"
                checked={isChecked}
                onChange={() => onToggle(edgeType)}
                className="sr-only"
              />
              <span
                className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border transition-colors ${
                  isChecked ? 'border-transparent' : 'border-gray-600 bg-gray-800'
                }`}
                style={isChecked ? { backgroundColor: color } : undefined}
              >
                {isChecked && (
                  <svg
                    className="h-3 w-3 text-content"
                    fill="none"
                    viewBox="0 0 24 24"
                    stroke="currentColor"
                    strokeWidth={3}
                  >
                    <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                  </svg>
                )}
              </span>
              <span
                className="inline-block h-1.5 w-1.5 rounded-full shrink-0"
                style={{ backgroundColor: color }}
              />
              {EDGE_LABEL_MAP[edgeType]}
            </label>
          );
        })}
      </div>
    </div>
  );
}
