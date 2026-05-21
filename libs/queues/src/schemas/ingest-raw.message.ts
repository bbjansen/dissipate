import type { PlatformType } from '@dissipate/domain';

export interface IngestRawMessage {
  event_id:             string;
  collector_id:         string;
  tier:                 'tier2' | 'tier3';
  platform:             PlatformType;
  // Partial<> is used because not all fields may be populated at this ingestion stage;
  // downstream consumers should validate before treating fields as present.
  observation:          Record<string, unknown>;
  received_at:          string;
  extension_version:    string;
  content_hash:         string;
  is_duplicate:         boolean;
  collector_trust_score: number;
  trace_id?:            string | null;
}
