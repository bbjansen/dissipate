'use client';

import { PanelShellBasic } from '@/shared/components/PanelShell';
import { LlmCostByTier } from '@/features/llm-finops/LlmCostByTier';

export function LlmCostByTierPanel() {
  return (
    <PanelShellBasic>
      <LlmCostByTier />
    </PanelShellBasic>
  );
}
