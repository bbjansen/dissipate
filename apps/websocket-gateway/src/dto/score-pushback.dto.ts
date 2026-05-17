// Canonical ScoreUpdatePayload emitted to Socket.IO clients (spec §7)
export interface ScoreUpdatePayload {
  pushed_at: string;
  scores: Array<{
    account_pseudonym: string;
    automation_score: number;
    coordination_score: number;
    model_version: string;
    updated_at: string;
  }>;
}

// Internal DTO parsed from the RabbitMQ envelope payload
export interface ScorePushbackDto {
  event: 'score_update';
  entity_type: 'account' | 'observation';
  entity_id: string;
  scores: {
    automation: number;   // 0.0–1.0
    coordination: number; // 0.0–1.0
  };
  confidence: number;
  model_version: string;
  timestamp: string;
}
