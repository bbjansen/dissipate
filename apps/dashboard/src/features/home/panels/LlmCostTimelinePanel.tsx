'use client';

import { PanelShellBasic } from '@/shared/components/PanelShell';
import { LlmCostTimeline } from '@/features/llm-finops/LlmCostTimeline';

export function LlmCostTimelinePanel() {
  return (
    <PanelShellBasic>
      <LlmCostTimeline />
    </PanelShellBasic>
  );
}
