// SPDX-License-Identifier: AGPL-3.0-only
import type { PlatformType } from './enums.js';

export interface AccountDto {
  account_pseudonym:  string;      // 64-char hex
  platform:           PlatformType;
  automation_score:   number;
  coordination_score: number;
  trust_score:        number;
  followers:          number | null;
  following:          number | null;
  account_age_days:   number | null;
  posting_regularity: number | null;
  last_seen_at:       string;      // ISO 8601
  model_version:      string;
}
