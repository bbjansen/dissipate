import type { PlatformType } from '@dissipate/domain';

export interface IngestValidMessage {
  observation_id:   string;
  event_id:         string;
  collector_id:     string;
  collector_trust_score: number;
  platform:         PlatformType;
  tier:             'tier2' | 'tier3';
  received_at:      string;
  is_first_seen:    boolean;
  dp_epsilon:       number;
  analysis_stages:  string[];

  // Flat observation fields consumed by analysis-pipeline workers
  platform_post_id:    string;
  platform_author_id:  string;
  observed_at:         string;
  obs_type:            string;

  text_hash:        string | null;
  text_length:      number | null;
  text_excerpt:     string | null;
  language:         string | null;

  likes:            number;
  reposts:          number;
  replies:          number;
  quotes:           number;
  views:            number;

  hashtags:         string[];
  urls:             string[];
  cascade_depth:    number;
  cascade_root_id:  string | null;
  reply_to_id:      string | null;
  media_count:      number;
  has_url:          boolean;
  has_media:        boolean;

  stego_flag:       boolean;
  stego_score:      number | null;

  account_creation_date: string | null;
  followers:        number;
  following:        number;
  posting_regularity: number | null;
}
