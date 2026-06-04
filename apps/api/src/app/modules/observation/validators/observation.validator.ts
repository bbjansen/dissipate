import { Injectable } from '@nestjs/common';
import { ObservationItemDto } from '../dto/request/observation-item.dto';

export interface ValidationResult {
  valid: boolean;
  rejection_code?: string;
}

const HEX64_RE = /^[0-9a-f]{64}$/;
const MAX_OBSERVED_AT_AGE_DAYS = 30;
const MAX_OBSERVED_AT_FUTURE_MINUTES = 5;
const MAX_PLATFORM_DATA_BYTES = 4096;

@Injectable()
export class ObservationValidator {
  validate(item: ObservationItemDto): ValidationResult {
    // Stage 4b: dp_epsilon NOT NULL (privacy invariant)
    if (item.dp_epsilon == null) {
      return { valid: false, rejection_code: 'DP_EPSILON_MISSING' };
    }
    if (item.dp_epsilon < 0.1 || item.dp_epsilon > 10.0) {
      return { valid: false, rejection_code: 'DP_EPSILON_OUT_OF_RANGE' };
    }

    // Stage 4a: HMAC format check for all pseudonymized IDs
    const hmacFields: Array<keyof ObservationItemDto> = [
      'platform_post_id',
      'platform_author_id',
      'cc_who',
      'cc_whom',
      'cascade_root_id',
      'reply_to_id',
      'repost_of_id',
      'text_hash',
    ];
    for (const field of hmacFields) {
      const val = item[field] as string | undefined | null;
      if (val != null && !HEX64_RE.test(val)) {
        return { valid: false, rejection_code: 'HMAC_FORMAT_INVALID' };
      }
    }

    // Stage 4c: observed_at range check
    const observedAt = new Date(item.observed_at).getTime();
    const now = Date.now();
    const maxAgeMs = MAX_OBSERVED_AT_AGE_DAYS * 24 * 60 * 60 * 1000;
    const maxFutureMs = MAX_OBSERVED_AT_FUTURE_MINUTES * 60 * 1000;
    if (observedAt < now - maxAgeMs || observedAt > now + maxFutureMs) {
      return { valid: false, rejection_code: 'OBSERVED_AT_OUT_OF_RANGE' };
    }

    // Stage 4e: platform_data size check
    if (item.platform_data != null) {
      const serialized = JSON.stringify(item.platform_data);
      if (serialized.length > MAX_PLATFORM_DATA_BYTES) {
        return { valid: false, rejection_code: 'PAYLOAD_TOO_LARGE' };
      }
    }

    return { valid: true };
  }
}
