export interface ScorePushbackDto {
  type?: 'score_update' | 'campaign_alert' | 'model_update';
  alert_type?: 'campaign_detected' | 'score_update';
  entity_type: 'account' | 'observation' | 'campaign';
  entity_id: string;
  scores: {
    automation?: number;
    coordination?: number;
    confidence?: number;
    layer1?: number;
    layer2?: number;
  };
  campaign?: {
    id?: string;
    name?: string;
    confidence?: number;
    campaign_id?: string;
    member_count?: number;
    signal_count?: number;
    edge_density?: number;
  };
  severity?: 'high' | 'medium' | 'low';
  title?: string;
  body?: string;
  timestamp?: string; // ISO 8601
}
