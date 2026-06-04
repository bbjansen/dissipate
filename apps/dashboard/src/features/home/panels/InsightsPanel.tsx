'use client';

import { PanelShellBasic } from '@/shared/components/PanelShell';
import { InsightsPanel as InsightsPanelContent } from '../InsightsPanel';

export function HomeInsightsPanel() {
  return (
    <PanelShellBasic>
      <InsightsPanelContent />
    </PanelShellBasic>
  );
}
