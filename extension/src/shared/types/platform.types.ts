export type PlatformType =
  | 'x_twitter'
  | 'reddit'
  | 'reddit_old'
  | 'facebook'
  | 'instagram'
  | 'bluesky'
  | 'tiktok'
  | 'mastodon'
  | 'youtube'
  | 'telegram';

export type ObservationType =
  | 'post'
  | 'reply'
  | 'repost'
  | 'quote'
  | 'comment'
  | 'media'
  | 'thread'
  | 'poll';

export interface SelectorConfig {
  platform: PlatformType;
  version: number;
  feed_container: string;
  post_item: string;
  author_handle: string;
  author_id_attr?: string;
  timestamp: string;
  text_body: string;
  like_count: string;
  repost_count: string;
  reply_count: string;
  view_count?: string;
  quote_count?: string;
  bookmark_count?: string;
  media_container?: string;
  social_context?: string;
  nested_quote?: string;
  hashtag_links?: string;
  url_links?: string;
}

export interface SelectorValidationResult {
  platform: PlatformType;
  selector_version: number;
  feed_found: boolean;
  posts_found_count: number;
  fields_matched: Record<string, boolean>;
  first_failure: string | null;
  validated_at: string;
}
