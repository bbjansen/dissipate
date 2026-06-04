'use client';

import { PanelShell, type IDockviewPanelProps } from '@/shared/components/dockview-workspace';
import { useAccountDetailContext } from '@/features/accounts/account-detail-context';
import { PostingPatternChart } from '@/features/accounts/posting-pattern-chart';

export function AccountPostingPatternPanelWrapper(_props: IDockviewPanelProps) {
  const { accountId } = useAccountDetailContext();
  return (
    <PanelShell>
      <PostingPatternChart accountId={accountId} />
    </PanelShell>
  );
}
