import { AuditLogPanelWrapper } from './audit-log-panel-wrapper';
import { AuditTimelinePanelWrapper } from './audit-timeline-panel-wrapper';
import { AuditActionsPanelWrapper } from './audit-actions-panel-wrapper';
import { AuditActorsPanelWrapper } from './audit-actors-panel-wrapper';

export const auditPanelComponents: Record<string, React.FC> = {
  'audit-log': AuditLogPanelWrapper,
  'audit-timeline': AuditTimelinePanelWrapper,
  'audit-actions': AuditActionsPanelWrapper,
  'audit-actors': AuditActorsPanelWrapper,
};
