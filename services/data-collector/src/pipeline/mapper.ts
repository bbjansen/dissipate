import type { RawTweet } from '../parser/tweet.parser.js';
import { hmacHex, sha256Hex } from './pseudonymizer.js';

const DEFAULT_DP_EPSILON = 0.5;

export interface ObservationItemDto {
  platform: 'x_twitter';
  platform_post_id: string;
  platform_author_id: string;
  observed_at: string;
  obs_type: string;
  dp_epsilon: number;
  text_hash: string;
  text_length: number;
  text_excerpt?: string;
  language: string;
  likes: number;
  reposts: number;
  replies: number;
  quotes: number;
  views: number;
  bookmarks: number;
  hashtags: string[];
  urls?: string[];
  has_url: boolean;
  has_media: boolean;
  media_count: number;
  media_keys?: string[];
  reply_to_id?: string;
  repost_of_id?: string;
  conversation_id?: string;
  possibly_sensitive: boolean;
  account_creation_date?: string;
  followers: number;
  following: number;
  source_app: string;
  cascade_depth?: number;
  platform_data?: Record<string, unknown>;
}

function parseXDate(dateStr: string): string {
  return new Date(dateStr).toISOString();
}

export function mapTweetToObservation(
  tweet: RawTweet,
  hmacKey: Buffer,
  tier: number,
): ObservationItemDto {
  const dto: ObservationItemDto = {
    platform: 'x_twitter',
    platform_post_id: hmacHex(tweet.restId, hmacKey),
    platform_author_id: hmacHex(tweet.authorRestId, hmacKey),
    observed_at: parseXDate(tweet.createdAt),
    obs_type: tweet.obsType,
    dp_epsilon: DEFAULT_DP_EPSILON,
    text_hash: sha256Hex(tweet.fullText),
    text_length: tweet.fullText.length,
    language: tweet.lang,
    likes: tweet.favoriteCount,
    reposts: tweet.retweetCount,
    replies: tweet.replyCount,
    quotes: tweet.quoteCount,
    views: tweet.viewCount,
    bookmarks: tweet.bookmarkCount,
    hashtags: tweet.hashtags,
    has_url: tweet.urls.length > 0,
    has_media: tweet.mediaCount > 0,
    media_count: tweet.mediaCount,
    possibly_sensitive: tweet.possiblySensitive,
    followers: tweet.authorFollowers,
    following: tweet.authorFollowing,
    source_app: tweet.sourceApp,
  };

  if (tier >= 3) {
    dto.text_excerpt = tweet.fullText.slice(0, 280);
  }

  if (tweet.urls.length > 0) {
    dto.urls = tweet.urls.map((url) => hmacHex(url, hmacKey));
  }

  if (tweet.inReplyToStatusId) {
    dto.reply_to_id = hmacHex(tweet.inReplyToStatusId, hmacKey);
  }

  if (tweet.repostOfId) {
    dto.repost_of_id = hmacHex(tweet.repostOfId, hmacKey);
  }

  if (tweet.conversationId) {
    dto.conversation_id = tweet.conversationId;
  }

  if (tweet.mediaKeys.length > 0) {
    dto.media_keys = tweet.mediaKeys;
  }

  if (tweet.authorCreatedAt) {
    dto.account_creation_date = parseXDate(tweet.authorCreatedAt);
  }

  // Ad tracking — store in platform_data
  if (tweet.isPromoted || tweet.adjacentAboveId || tweet.adjacentBelowId) {
    const adContext: Record<string, unknown> = {};
    if (tweet.isPromoted) {
      adContext.is_promoted = true;
      if (tweet.promotedMetadata) {
        adContext.promoted_metadata = tweet.promotedMetadata;
      }
    }
    if (tweet.adjacentAboveId) {
      adContext.adjacent_above_id = hmacHex(tweet.adjacentAboveId, hmacKey);
    }
    if (tweet.adjacentBelowId) {
      adContext.adjacent_below_id = hmacHex(tweet.adjacentBelowId, hmacKey);
    }
    dto.platform_data = { ...dto.platform_data, ...adContext };
  }

  return dto;
}
