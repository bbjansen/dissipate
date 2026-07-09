'use client';
import { useQuery } from '@tanstack/react-query';
import { apiClient, ApiError } from '@/shared/api/api.client';

interface AuditEntry {
  id: string;
  campaign_id: string;
  action: string;
  actor_id: string | null;
  actor_role: string | null;
  details: Record<string, unknown> | null;
  created_at: string;
}

interface Props {
  campaignId: string;
}

const ACTION_CONFIG: Record<string, { icon: string; color: string; label: string }> = {
  detected: { icon: '\u25C9', color: 'text-accent', label: 'Detected' },
  opened: { icon: '\u25B6', color: 'text-cyan-300', label: 'Opened for Review' },
  confirmed: { icon: '\u2713', color: 'text-green-400', label: 'Confirmed' },
  disputed: { icon: '\u26A0', color: 'text-amber-400', label: 'Disputed' },
  retracted: { icon: '\u2717', color: 'text-red-400', label: 'Retracted' },
  archived: { icon: '\u2610', color: 'text-content-secondary', label: 'Archived' },
  note_added: { icon: '\u270E', color: 'text-content', label: 'Note Added' },
  escalated: { icon: '\u2191', color: 'text-orange-400', label: 'Escalated' },
};

const ACTION_DOT_CLASSES: Record<string, string> = {
  detected: 'bg-cyan-400',
  opened: 'bg-cyan-300',
  confirmed: 'bg-green-400',
  disputed: 'bg-amber-400',
  retracted: 'bg-red-400',
  archived: 'bg-gray-400',
  note_added: 'bg-gray-300',
  escalated: 'bg-orange-400',
};

function formatTimestamp(iso: string): string {
  const d = new Date(iso);
  return d.toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
}

function renderDetails(details: Record<string, unknown> | null): string | null {
  if (!details) return null;
  const parts: string[] = [];
  if (details.previous_status) parts.push(`from ${details.previous_status}`);
  if (details.review_notes) parts.push(String(details.review_notes));
  if (details.reason) parts.push(String(details.reason));
  return parts.length > 0 ? parts.join(' \u2014 ') : null;
}

export function CampaignAuditTrail({ campaignId }: Props) {
  const {
    data: entries = [],
    isLoading,
    isError,
    error,
  } = useQuery<AuditEntry[]>({
    queryKey: ['campaign', campaignId, 'audit'],
    queryFn: () => apiClient<AuditEntry[]>(`/v1/campaigns/${campaignId}/audit`),
    staleTime: 30_000,
    retry: false,
  });

  if (isLoading) {
    return (
      <div className="space-y-3">
        <div className="animate-pulse space-y-2">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-10 rounded bg-gray-800/50" />
          ))}
        </div>
      </div>
    );
  }

  // The audit trail is staff-gated (@Roles('analyst','guardian','staff')); a
  // community/collector session gets 403. Say so explicitly rather than
  // implying the campaign simply has no history.
  if (isError) {
    const restricted = (error as ApiError | undefined)?.status === 403;
    return (
      <div className="space-y-3">
        <p className="text-xs text-content-muted">
          {restricted
            ? 'The audit trail is restricted to analysts and above.'
            : 'Unable to load the audit trail.'}
        </p>
      </div>
    );
  }

  if (entries.length === 0) {
    return (
      <div className="space-y-3">
        <p className="text-xs text-content-muted">No audit entries recorded yet.</p>
      </div>
    );
  }

  return (
    <section aria-label="Campaign audit trail" className="space-y-3">
      <div className="relative">
        {/* Vertical line */}
        <div className="absolute left-3 top-2 bottom-2 w-px bg-gray-700" />

        <div className="space-y-0">
          {entries.map((entry, idx) => {
            const config = ACTION_CONFIG[entry.action] ?? {
              icon: '\u2022',
              color: 'text-content-secondary',
              label: entry.action,
            };
            const dotClass = ACTION_DOT_CLASSES[entry.action] ?? 'bg-gray-400';
            const detailText = renderDetails(entry.details);
            const isLast = idx === entries.length - 1;

            return (
              <div key={entry.id} className="relative flex items-start gap-3 pl-0">
                {/* Timeline dot */}
                <div className="relative z-10 flex h-6 w-6 shrink-0 items-center justify-center">
                  <span className={`h-2.5 w-2.5 rounded-full ${dotClass}`} />
                </div>

                {/* Content */}
                <div className={`flex-1 pb-4 ${isLast ? 'pb-0' : ''}`}>
                  <div className="flex items-baseline gap-2">
                    <span className={`text-xs font-medium ${config.color}`}>
                      {config.icon} {config.label}
                    </span>
                    {entry.actor_role && (
                      <span className="rounded bg-gray-800 px-1.5 py-0.5 text-xs text-content-secondary">
                        {entry.actor_role}
                      </span>
                    )}
                    <time className="ml-auto text-xs text-content-muted">
                      {formatTimestamp(entry.created_at)}
                    </time>
                  </div>
                  {detailText && (
                    <p className="mt-0.5 text-xs text-content-muted line-clamp-2">{detailText}</p>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
