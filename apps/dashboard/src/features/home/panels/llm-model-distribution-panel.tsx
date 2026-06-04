'use client';

import { PanelShellBasic } from '@/shared/components/panel-shell';
import { LlmModelDistribution } from '@/features/llm-finops/llm-model-distribution';

export function LlmModelDistributionPanel() {
  return (
    <PanelShellBasic>
      <LlmModelDistribution />
    </PanelShellBasic>
  );
}
