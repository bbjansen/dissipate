'use client';

import { PanelShellBasic } from '@/shared/components/panel-shell';
import { DeepAnalysisPanel as DeepAnalysis } from '../deep-analysis-panel';

export function DeepAnalysisPanelWrapper() {
  return (
    <PanelShellBasic>
      <DeepAnalysis />
    </PanelShellBasic>
  );
}
