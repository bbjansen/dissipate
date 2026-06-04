export const AUDIT_PAGE_LIMIT = 25;

export const ACTION_OPTIONS = [
  { value: '', label: 'All Actions' },
  { value: 'login', label: 'Login' },
  { value: 'logout', label: 'Logout' },
  { value: 'campaign.confirm', label: 'Campaign Confirm' },
  { value: 'campaign.dispute', label: 'Campaign Dispute' },
  { value: 'campaign.retract', label: 'Campaign Retract' },
  { value: 'campaign.open', label: 'Campaign Open' },
  { value: 'campaign.detected', label: 'Campaign Detected' },
  { value: 'alert.acknowledge', label: 'Alert Acknowledge' },
  { value: 'alert.dismiss', label: 'Alert Dismiss' },
  { value: 'account.view', label: 'Account View' },
  { value: 'report.generate', label: 'Report Generate' },
  { value: 'export.csv', label: 'Export CSV' },
  { value: 'observation.flag', label: 'Observation Flag' },
  { value: 'observation.batch_ingested', label: 'Observation Batch Ingested' },
  { value: 'config_update', label: 'Config Update' },
  { value: 'system.started', label: 'System Started' },
  { value: 'pipeline.enrichment_milestone', label: 'Pipeline Enrichment Milestone' },
  { value: 'llm.circuit_opened', label: 'LLM Circuit Opened' },
  { value: 'llm.circuit_closed', label: 'LLM Circuit Closed' },
  { value: 'llm.provider_exhausted', label: 'LLM Providers Exhausted' },
];

export const RESOURCE_TYPE_OPTIONS = [
  { value: '', label: 'All Resources' },
  { value: 'campaign', label: 'Campaign' },
  { value: 'account', label: 'Account' },
  { value: 'alert', label: 'Alert' },
  { value: 'observation', label: 'Observation' },
  { value: 'entity', label: 'Entity' },
  { value: 'report', label: 'Report' },
  { value: 'session', label: 'Session' },
  { value: 'api', label: 'API' },
  { value: 'config', label: 'Config' },
  { value: 'llm_provider', label: 'LLM Provider' },
];

export const DATE_RANGE_OPTIONS = [
  { value: '', label: 'All Time' },
  { value: '1h', label: 'Last Hour' },
  { value: '24h', label: 'Last 24 Hours' },
  { value: '7d', label: 'Last 7 Days' },
  { value: '30d', label: 'Last 30 Days' },
];
