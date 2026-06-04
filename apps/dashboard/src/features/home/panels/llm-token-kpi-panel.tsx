'use client';

import { PanelShellBasic } from '@/shared/components/panel-shell';
import { LlmTokenKpi } from '@/features/llm-finops/llm-token-kpi';

export function LlmTokenKpiPanel() {
  return (
    <PanelShellBasic>
      <LlmTokenKpi />
    </PanelShellBasic>
  );
}
