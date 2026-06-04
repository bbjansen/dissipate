'use client';

import { PanelShell, type IDockviewPanelProps } from '@/shared/components/DockviewWorkspace';
import { useAccountDetailContext } from '@/features/accounts/AccountDetailContext';
import { AccountCampaignList } from '@/features/accounts/AccountCampaignList';

export function AccountCampaignListPanelWrapper(_props: IDockviewPanelProps) {
  const { accountId } = useAccountDetailContext();
  return (
    <PanelShell>
      <AccountCampaignList accountId={accountId} />
    </PanelShell>
  );
}
