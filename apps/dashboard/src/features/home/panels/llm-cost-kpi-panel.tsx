'use client';

import { PanelShellBasic } from '@/shared/components/panel-shell';
import { LlmCostKpi } from '@/features/llm-finops/llm-cost-kpi';

export function LlmCostKpiPanel() {
  return (
    <PanelShellBasic>
      <LlmCostKpi />
    </PanelShellBasic>
  );
}
