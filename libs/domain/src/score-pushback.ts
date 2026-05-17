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
  type:        'score_update' | 'campaign_alert' | 'model_update';
  entity_type: 'account' | 'observation' | 'campaign';
  entity_id:   string;
  scores:      { automation: number; coordination: number };
  campaign?:   { id: string; name: string; confidence: number };
  timestamp:   string;
}
