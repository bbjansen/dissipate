'use client';

import { PanelShellBasic } from '@/shared/components/PanelShell';
import { LlmCacheKpi } from '@/features/llm-finops/LlmCacheKpi';

export function LlmCacheKpiPanel() {
  return (
    <PanelShellBasic>
      <LlmCacheKpi />
    </PanelShellBasic>
  );
}
