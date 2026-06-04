'use client';

import { PanelShellBasic } from '@/shared/components/panel-shell';
import { InsightsPanel as InsightsPanelContent } from '../insights-panel';

export function HomeInsightsPanel() {
  return (
    <PanelShellBasic>
      <InsightsPanelContent />
    </PanelShellBasic>
  );
}
