'use client';

interface CampaignCompareSharedIntelProps {
  sharedNarratives: string[];
  sharedHashtags: string[];
}

export function CampaignCompareSharedIntel({
  sharedNarratives,
  sharedHashtags,
}: CampaignCompareSharedIntelProps) {
  if (sharedNarratives.length === 0 && sharedHashtags.length === 0) return null;

  return (
    <div className="rounded-lg bg-white/[0.02] p-5 space-y-4">
      <h3 className="text-xs font-semibold uppercase tracking-wider text-content-secondary">
        Shared Intelligence
      </h3>
      {sharedNarratives.length > 0 && (
        <div>
          <p className="mb-1.5 text-xs font-medium uppercase tracking-wider text-content-muted">
            Shared Narratives
          </p>
          <div className="flex flex-wrap gap-1">
            {sharedNarratives.map((n, i) => (
              <span
                key={i}
                className="rounded-md bg-emerald-900/20 px-2 py-0.5 text-xs font-medium text-emerald-400 ring-1 ring-emerald-800/30"
              >
                {n}
              </span>
            ))}
          </div>
        </div>
      )}
      {sharedHashtags.length > 0 && (
        <div>
          <p className="mb-1.5 text-xs font-medium uppercase tracking-wider text-content-muted">
            Shared Hashtags
          </p>
          <div className="flex flex-wrap gap-1">
            {sharedHashtags.map((h, i) => (
              <span
                key={i}
                className="rounded-md bg-blue-900/30 px-2 py-0.5 text-xs font-medium text-blue-300 ring-1 ring-blue-800/40"
              >
                #{h}
              </span>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
