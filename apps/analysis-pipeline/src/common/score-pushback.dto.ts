export interface ScorePushbackDto {
  type: 'score_update' | 'campaign_alert' | 'model_update';
  entity_type: 'account' | 'observation' | 'campaign';
  entity_id: string;
  scores: { automation: number; coordination: number };
  campaign?: { id: string; name: string; confidence: number };
  timestamp: string; // ISO 8601
}
