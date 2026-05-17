// SPDX-License-Identifier: AGPL-3.0-only
import type { CampaignStatus } from './enums.js';

export interface CampaignDto {
  id:               string;
  slug:             string;
  status:           CampaignStatus;
  confidence_score: number;
  first_activity:   string;        // ISO 8601
  last_activity:    string;        // ISO 8601
  member_count:     number;
  narrative_summary: string | null;
  confirmed_at:     string | null; // ISO 8601
}

export interface CampaignEvidencePermalink {
  campaign_id:       string;
  confidence_score:  number;
  narrative_summary: string;
  evidence_summary:  string;       // e.g. "47 co-link events, 12 burst windows"
  first_observed:    string;       // ISO 8601
  last_observed:     string;       // ISO 8601
  confirmed_at:      string;       // ISO 8601
  member_count:      number;
  confirming_analyst: string;
  signed_at:         string;       // ISO 8601
  algorithm:         'HMAC-SHA256';
}
