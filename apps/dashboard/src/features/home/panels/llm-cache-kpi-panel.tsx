'use client';

import { PanelShellBasic } from '@/shared/components/panel-shell';
import { LlmCacheKpi } from '@/features/llm-finops/llm-cache-kpi';

export function LlmCacheKpiPanel() {
  return (
    <PanelShellBasic>
      <LlmCacheKpi />
    </PanelShellBasic>
  );
}
