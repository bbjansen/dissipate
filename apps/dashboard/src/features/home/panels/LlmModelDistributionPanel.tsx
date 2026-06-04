'use client';

import { PanelShellBasic } from '@/shared/components/PanelShell';
import { LlmModelDistribution } from '@/features/llm-finops/LlmModelDistribution';

export function LlmModelDistributionPanel() {
  return (
    <PanelShellBasic>
      <LlmModelDistribution />
    </PanelShellBasic>
  );
}
