'use client';

interface SectionCardProps {
  title: string;
  description: string;
  children: React.ReactNode;
  saving: boolean;
  onSave: () => void;
}

export function SectionCard({ title, description, children, saving, onSave }: SectionCardProps) {
  return (
    <div className="rounded-xl bg-white/[0.02] p-6">
      <div className="mb-5 flex items-center justify-between">
        <div>
          <h2 className="text-xs font-semibold text-content">{title}</h2>
          <p className="mt-0.5 text-xs text-content-muted">{description}</p>
        </div>
        <button
          onClick={onSave}
          disabled={saving}
          className="flex items-center gap-1.5 text-xs bg-cyan-600/80 hover:bg-cyan-500/80 text-content rounded-lg px-3 py-1.5 transition-colors disabled:cursor-not-allowed disabled:opacity-50"
        >
          {saving ? (
            <svg className="h-3.5 w-3.5 animate-spin" fill="none" viewBox="0 0 24 24">
              <circle
                className="opacity-25"
                cx="12"
                cy="12"
                r="10"
                stroke="currentColor"
                strokeWidth="4"
              />
              <path
                className="opacity-75"
                fill="currentColor"
                d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"
              />
            </svg>
          ) : (
            <svg
              className="h-3.5 w-3.5"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth={2}
            >
              <path strokeLinecap="round" strokeLinejoin="round" d="M4.5 12.75l6 6 9-13.5" />
            </svg>
          )}
          {saving ? 'Saving...' : 'Save'}
        </button>
      </div>
      <div className="space-y-4">{children}</div>
    </div>
  );
}
