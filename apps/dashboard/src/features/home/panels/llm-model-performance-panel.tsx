'use client';

import { PanelShellBasic } from '@/shared/components/panel-shell';
import { LlmModelPerformance } from '@/features/llm-finops/llm-model-performance';

export function LlmModelPerformancePanel() {
  return (
    <PanelShellBasic>
      <LlmModelPerformance />
    </PanelShellBasic>
  );
}
