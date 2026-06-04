'use client';

import { PanelShellBasic } from '@/shared/components/PanelShell';
import { LlmModelPerformance } from '@/features/llm-finops/LlmModelPerformance';

export function LlmModelPerformancePanel() {
  return (
    <PanelShellBasic>
      <LlmModelPerformance />
    </PanelShellBasic>
  );
}
