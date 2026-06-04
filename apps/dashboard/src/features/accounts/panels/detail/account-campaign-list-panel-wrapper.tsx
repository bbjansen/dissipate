'use client';

import { PanelShell, type IDockviewPanelProps } from '@/shared/components/dockview-workspace';
import { useAccountDetailContext } from '@/features/accounts/account-detail-context';
import { AccountCampaignList } from '@/features/accounts/account-campaign-list';

export function AccountCampaignListPanelWrapper(_props: IDockviewPanelProps) {
  const { accountId } = useAccountDetailContext();
  return (
    <PanelShell>
      <AccountCampaignList accountId={accountId} />
    </PanelShell>
  );
}
