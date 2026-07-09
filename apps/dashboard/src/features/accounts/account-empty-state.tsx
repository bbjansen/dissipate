'use client';

import { useHasServerAuth } from '@/shared/hooks/use-local-rpc';
import { ConnectXButton } from '@/shared/components/connect-x-button';

interface Props {
  /** What connecting unlocks, e.g. "coordination edges", "score history". */
  feature: string;
  /** Message shown to connected users when the resource is genuinely empty. */
  connectedEmptyMessage: string;
}

/**
 * Empty state for the tier-gated account detail sub-resources (edges, score
 * history, campaigns, entities). Those queries stay disabled until the user
 * connects X (tier 2+), so a bare "no data" reads as "nothing here" when it
 * actually means "locked". Distinguish the two: prompt to connect when the user
 * has no server session, otherwise show the genuine empty message.
 */
export function AccountEmptyState({ feature, connectedEmptyMessage }: Props) {
  const hasAuth = useHasServerAuth();

  if (hasAuth) {
    return <p className="py-8 text-center text-xs text-content-muted">{connectedEmptyMessage}</p>;
  }

  return (
    <div className="flex flex-col items-center gap-3 py-8 text-center">
      <p className="max-w-[220px] text-xs text-content-muted">
        Connect X to unlock {feature} for this account.
      </p>
      <ConnectXButton size="sm" />
    </div>
  );
}
