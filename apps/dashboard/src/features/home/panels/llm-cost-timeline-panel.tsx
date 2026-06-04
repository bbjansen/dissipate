'use client';

import { PanelShellBasic } from '@/shared/components/panel-shell';
import { LlmCostTimeline } from '@/features/llm-finops/llm-cost-timeline';

export function LlmCostTimelinePanel() {
  return (
    <PanelShellBasic>
      <LlmCostTimeline />
    </PanelShellBasic>
  );
}
