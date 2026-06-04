'use client';

import { PanelShellBasic } from '@/shared/components/PanelShell';
import { LlmCostKpi } from '@/features/llm-finops/LlmCostKpi';

export function LlmCostKpiPanel() {
  return (
    <PanelShellBasic>
      <LlmCostKpi />
    </PanelShellBasic>
  );
}
