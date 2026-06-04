'use client';

import { PanelShellBasic } from '@/shared/components/PanelShell';
import { DeepAnalysisPanel as DeepAnalysis } from '../DeepAnalysisPanel';

export function DeepAnalysisPanelWrapper() {
  return (
    <PanelShellBasic>
      <DeepAnalysis />
    </PanelShellBasic>
  );
}
