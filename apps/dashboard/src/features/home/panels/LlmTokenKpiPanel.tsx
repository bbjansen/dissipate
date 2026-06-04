'use client';

import { PanelShellBasic } from '@/shared/components/PanelShell';
import { LlmTokenKpi } from '@/features/llm-finops/LlmTokenKpi';

export function LlmTokenKpiPanel() {
  return (
    <PanelShellBasic>
      <LlmTokenKpi />
    </PanelShellBasic>
  );
}
