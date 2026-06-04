import { AuditLogPanelWrapper } from './AuditLogPanelWrapper';
import { AuditTimelinePanelWrapper } from './AuditTimelinePanelWrapper';
import { AuditActionsPanelWrapper } from './AuditActionsPanelWrapper';
import { AuditActorsPanelWrapper } from './AuditActorsPanelWrapper';

export const auditPanelComponents: Record<string, React.FC> = {
  'audit-log': AuditLogPanelWrapper,
  'audit-timeline': AuditTimelinePanelWrapper,
  'audit-actions': AuditActionsPanelWrapper,
  'audit-actors': AuditActorsPanelWrapper,
};
