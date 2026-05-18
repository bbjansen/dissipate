// SPDX-License-Identifier: AGPL-3.0-only

/** Canonical score pushback payload — matches design spec §6.12 exactly. */
export interface ScoreEntry {
  account_pseudonym:  string;   // 64-char hex HMAC output
  automation_score:   number;   // 0.0–1.0
  coordination_score: number;   // 0.0–1.0
  model_version:      string;   // semver string
  updated_at:         string;   // ISO 8601
}

export interface ScorePushbackPayload {
  pushed_at: string;            // ISO 8601
  scores:    ScoreEntry[];
}

export interface ScorePushbackDto {
  type?:        'score_update' | 'campaign_alert' | 'model_update';
  alert_type?:  'campaign_detected' | 'score_update';
  entity_type:  'account' | 'observation' | 'campaign';
  entity_id:    string;
  scores:       { automation?: number; coordination?: number; confidence?: number; layer1?: number; layer2?: number };
  campaign?:    { id?: string; name?: string; confidence?: number; campaign_id?: string; member_count?: number; signal_count?: number; edge_density?: number };
  severity?:    'high' | 'medium' | 'low';
  title?:       string;
  body?:        string;
  timestamp?:   string;
}
