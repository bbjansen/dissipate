'use client';

import { PanelShell, type IDockviewPanelProps } from '@/shared/components/dockview-workspace';
import { useAccountDetailContext } from '@/features/accounts/account-detail-context';
import { ToneSentimentProfile } from '@/features/accounts/tone-sentiment-profile';

export function AccountToneSentimentPanelWrapper(_props: IDockviewPanelProps) {
  const { accountId } = useAccountDetailContext();
  return (
    <PanelShell>
      <ToneSentimentProfile accountId={accountId} />
    </PanelShell>
  );
}
