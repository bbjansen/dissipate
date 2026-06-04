/**
 * Parse a single X tweet result blob into a flat RawObservation.
 *
 * Handles the multiple shapes X has shipped (`legacy.*` vs `core.*` for user
 * fields, `TweetWithVisibilityResults` wrapping, etc.) and produces the
 * canonical observation our pipeline consumes downstream.
 */

import type { RawObservation } from '../../shared/types/observation.types';
import type { ObservationType } from '../../shared/types/platform.types';

export function parseTweetResult(
  result: Record<string, unknown>,
  sessionId: string
): RawObservation | null {
  // TweetWithVisibilityResults wraps the actual tweet one level deeper
  const tweet: Record<string, unknown> =
    result.__typename === 'TweetWithVisibilityResults'
      ? ((result.tweet as Record<string, unknown>) ?? result)
      : result;

  const legacy = tweet.legacy as Record<string, unknown> | undefined;
  if (!legacy) {
    console.log('[DISSIPATE D_pr] no legacy — tweet keys:', Object.keys(tweet));
    return null;
  }

  const postId = (legacy.id_str ?? tweet.rest_id) as string | undefined;
  if (!postId) {
    console.log('[DISSIPATE D_pr] no postId');
    return null;
  }

  const createdAt = legacy.created_at as string | undefined;
  if (!createdAt) {
    console.log('[DISSIPATE D_pr] no createdAt');
    return null;
  }

  const author = extractAuthor(tweet);
  if (!author) return null;

  const fullText = ((legacy.full_text ?? legacy.text) as string) ?? '';
  const interaction = extractInteractionType(legacy);
  const entities = extractEntities(legacy);
  const media = extractMedia(legacy);
  const meta = extractMeta(legacy);
  const views = parseInt(((tweet.views as Record<string, unknown>)?.count as string) ?? '0', 10);

  const obs: RawObservation = {
    platform: 'x_twitter',
    platform_post_id: postId,
    platform_author_id: author.handle.toLowerCase(),
    observed_at: new Date(createdAt).toISOString(),
    obs_type: interaction.obsType,
    raw_text: fullText,
    text_length: fullText.length,
    likes: (legacy.favorite_count as number) ?? 0,
    reposts: (legacy.retweet_count as number) ?? 0,
    replies: (legacy.reply_count as number) ?? 0,
    quotes: (legacy.quote_count as number) ?? 0,
    views: Number.isNaN(views) ? 0 : views,
    bookmarks: (legacy.bookmark_count as number) ?? 0,
    hashtags: entities.hashtags,
    urls: entities.urls,
    media_count: media.mediaCount,
    has_url: entities.urls.length > 0,
    has_media: media.mediaCount > 0,
    cascade_depth: legacy.in_reply_to_status_id_str ? 1 : 0,
    collector_session_id: sessionId,
  };

  if (meta.lang) obs.language = meta.lang;
  if (interaction.replyToId) obs.reply_to_id = interaction.replyToId;
  if (interaction.repostOfId) obs.repost_of_id = interaction.repostOfId;
  if (meta.conversationId) obs.conversation_id = meta.conversationId;
  if (meta.sourceApp) obs.source_app = meta.sourceApp;
  if (meta.possiblySensitive != null) obs.possibly_sensitive = meta.possiblySensitive;
  if (media.mediaKeys.length > 0) obs.media_keys = media.mediaKeys;
  if (media.mediaUrls.length > 0) obs.media_urls = media.mediaUrls;
  if (author.accountCreatedAt) {
    obs.account_creation_date = new Date(author.accountCreatedAt).toISOString();
  }
  if (author.followersCount !== undefined) obs.followers = author.followersCount;
  if (author.followingCount !== undefined) obs.following = author.followingCount;
  if (author.location) obs.location = author.location;

  return obs;
}

export function extractTweetResultFromItemContent(
  itemContent: Record<string, unknown>
): Record<string, unknown> | null {
  const itemType = (itemContent.itemType ?? itemContent.__typename) as string | undefined;
  console.log(
    '[DISSIPATE D_ic] itemType:',
    itemContent.itemType,
    '__typename:',
    itemContent.__typename
  );
  if (itemType !== 'TimelineTweet') return null;
  return (
    ((itemContent.tweet_results as Record<string, unknown>)?.result as
      | Record<string, unknown>
      | undefined) ?? null
  );
}

// ── Author / interaction / entities / media / meta extractors ──────────────

interface AuthorBlock {
  handle: string;
  accountCreatedAt: string | undefined;
  followersCount: number | undefined;
  followingCount: number | undefined;
  location: string | undefined;
}

function extractAuthor(tweet: Record<string, unknown>): AuthorBlock | null {
  // X migrated some user fields from `legacy` to `core` in newer API versions
  const userResult = (
    (tweet.core as Record<string, unknown>)?.user_results as Record<string, unknown>
  )?.result as Record<string, unknown> | undefined;
  const userLegacy = userResult?.legacy as Record<string, unknown> | undefined;
  const userCore = userResult?.core as Record<string, unknown> | undefined;
  const handle = (userLegacy?.screen_name ?? userCore?.screen_name) as string | undefined;
  if (!handle) {
    console.log(
      '[DISSIPATE D_pr] no authorHandle — userResult keys:',
      Object.keys(userResult ?? {})
    );
    return null;
  }

  return {
    handle,
    accountCreatedAt: (userLegacy?.created_at ?? userCore?.created_at) as string | undefined,
    followersCount: (userLegacy?.followers_count ?? userCore?.followers_count) as
      | number
      | undefined,
    followingCount: (userLegacy?.friends_count ?? userCore?.friends_count) as number | undefined,
    location: (userLegacy?.location as string | undefined) || undefined,
  };
}

interface InteractionBlock {
  obsType: ObservationType;
  replyToId: string | undefined;
  repostOfId: string | undefined;
}

function extractInteractionType(legacy: Record<string, unknown>): InteractionBlock {
  if (legacy.retweeted_status_id_str) {
    return {
      obsType: 'repost',
      replyToId: undefined,
      repostOfId: legacy.retweeted_status_id_str as string,
    };
  }
  if (legacy.in_reply_to_status_id_str) {
    return {
      obsType: 'reply',
      replyToId: legacy.in_reply_to_status_id_str as string,
      repostOfId: undefined,
    };
  }
  if (legacy.quoted_status_id_str) {
    return {
      obsType: 'quote',
      replyToId: legacy.quoted_status_id_str as string,
      repostOfId: undefined,
    };
  }
  return { obsType: 'post', replyToId: undefined, repostOfId: undefined };
}

function extractEntities(legacy: Record<string, unknown>): { hashtags: string[]; urls: string[] } {
  const entities = legacy.entities as Record<string, unknown> | undefined;
  const hashtags = ((entities?.hashtags as Array<Record<string, unknown>>) ?? [])
    .map((h) => (h.text as string) ?? '')
    .filter(Boolean);
  const urls = ((entities?.urls as Array<Record<string, unknown>>) ?? [])
    .map((u) => (u.expanded_url as string) ?? '')
    .filter(Boolean);
  return { hashtags, urls };
}

interface MediaBlock {
  mediaCount: number;
  mediaKeys: string[];
  mediaUrls: string[];
}

function extractMedia(legacy: Record<string, unknown>): MediaBlock {
  const entities = legacy.entities as Record<string, unknown> | undefined;
  const mediaCount = ((entities?.media as unknown[]) ?? []).length;

  // Media keys + CDN URLs for fingerprinting, stego analysis, and CLIP embeddings
  const extMedia = (legacy.extended_entities as Record<string, unknown>)?.media as
    | Array<Record<string, unknown>>
    | undefined;
  const mediaKeys = (extMedia ?? [])
    .map((m) => (m.media_key ?? m.id_str) as string | undefined)
    .filter(Boolean) as string[];
  const mediaUrls = (extMedia ?? [])
    .map((m) => (m.media_url_https ?? m.media_url) as string | undefined)
    .filter(Boolean) as string[];

  return { mediaCount, mediaKeys, mediaUrls };
}

interface MetaBlock {
  lang: string | undefined;
  sourceApp: string | undefined;
  conversationId: string | undefined;
  possiblySensitive: boolean | undefined;
}

function extractMeta(legacy: Record<string, unknown>): MetaBlock {
  // Source app (e.g. "Twitter Web App", "TweetDeck") — valuable for bot detection
  // X's legacy.source is an HTML string like '<a href="...">Twitter Web App</a>'
  const rawSource = (legacy.source as string) ?? '';
  const sourceMatch = rawSource.match(/>([^<]+)</);
  const sourceApp = sourceMatch ? sourceMatch[1] : rawSource || undefined;

  return {
    lang: legacy.lang as string | undefined,
    sourceApp,
    conversationId: legacy.conversation_id_str as string | undefined,
    possiblySensitive: legacy.possibly_sensitive as boolean | undefined,
  };
}
