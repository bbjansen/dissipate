export interface DeletionEventMessage {
  deletion_audit_id:        string;
  collector_id:             string;
  requested_at:             string;
  deleted_observation_ids:  string[];
  deleted_event_count:      number;
  affected_campaign_ids:    string[];
  deletion_reason:          string;
  immediate:                boolean;
}
