import { PlatformType } from '../../domain/src/enums/platform-type.enum';

export interface IngestValidMessage {
  observation_id:   string;
  event_id:         string;
  collector_id:     string;
  platform:         PlatformType;
  observation:      Record<string, unknown>; // StoredObservationDto
  received_at:      string;
  is_first_seen:    boolean;
  dp_epsilon:       number;
  analysis_stages:  string[];
}
