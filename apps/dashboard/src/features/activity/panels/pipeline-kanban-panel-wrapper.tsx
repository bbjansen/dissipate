'use client';

import { PanelShellBasic } from '@/shared/components/panel-shell';
import { PipelineKanban } from '../pipeline-kanban';

export function PipelineKanbanPanelWrapper() {
  return (
    <PanelShellBasic>
      <PipelineKanban />
    </PanelShellBasic>
  );
}
