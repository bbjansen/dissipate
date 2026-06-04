'use client';

import { PanelShellBasic } from '@/shared/components/panel-shell';
import { LlmCostByTier } from '@/features/llm-finops/llm-cost-by-tier';

export function LlmCostByTierPanel() {
  return (
    <PanelShellBasic>
      <LlmCostByTier />
    </PanelShellBasic>
  );
}
