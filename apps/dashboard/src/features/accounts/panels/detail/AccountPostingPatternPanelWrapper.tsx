'use client';

import { PanelShell, type IDockviewPanelProps } from '@/shared/components/DockviewWorkspace';
import { useAccountDetailContext } from '@/features/accounts/AccountDetailContext';
import { PostingPatternChart } from '@/features/accounts/PostingPatternChart';

export function AccountPostingPatternPanelWrapper(_props: IDockviewPanelProps) {
  const { accountId } = useAccountDetailContext();
  return (
    <PanelShell>
      <PostingPatternChart accountId={accountId} />
    </PanelShell>
  );
}
