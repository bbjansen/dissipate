'use client';

import { PanelShellBasic } from '@/shared/components/PanelShell';
import { PipelineKanban } from '../PipelineKanban';

export function PipelineKanbanPanelWrapper() {
  return (
    <PanelShellBasic>
      <PipelineKanban />
    </PanelShellBasic>
  );
}
