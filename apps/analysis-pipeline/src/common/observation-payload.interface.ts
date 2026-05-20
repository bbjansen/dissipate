export interface ObservationPayload {
  observation_id: string;
  platform: string;
  platform_post_id: string;
  platform_author_id: string;
  collector_id: string;
  collector_trust_score: number;
  tier: 'tier2' | 'tier3';
  observed_at: string; // ISO 8601
  obs_type: string;    // 'post' | 'reply' | 'repost' | 'quote' | 'comment'

  text_hash: string | null;
  text_length: number | null;
  text_excerpt: string | null;
  language: string | null;

  likes: number;
  reposts: number;
  replies: number;
  quotes: number;
  views: number;

  hashtags: string[];
  urls: string[];
  cascade_depth: number;
  cascade_root_id: string | null;
  reply_to_id: string | null;
  media_count: number;
  has_url: boolean;
  has_media: boolean;
  phash: string | null;
  dhash: string | null;

  stego_flag: boolean;
  stego_score: number | null;

  account_creation_date: string | null; // ISO 8601
  followers: number;
  following: number;
  posting_regularity: number | null;
  analysis_stages?: string[];
}
