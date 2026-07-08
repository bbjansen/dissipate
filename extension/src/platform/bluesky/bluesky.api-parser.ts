/**
 * Bluesky (AT Protocol) feed API parser.
 *
 * bsky.app calls XRPC feed endpoints that return `{ feed: [ { post: {...} } ] }`
 * where each `post` is an `app.bsky.feed.defs#postView`. This module decodes a
 * single post view into the canonical RawObservation our pipeline consumes,
 * mapping fields to MATCH the X / Twitter parser exactly (raw un-hashed ids,
 * downstream handles pseudonymization).
 *
 * Decomposition:
 *   - bluesky.api-parser.url-matcher — isBlueskyFeedUrl predicate
 *   - bluesky.api-parser (this)      — parseBlueskyFeedResponse loop + post map
 */

import type { RawObservation } from '../../shared/types/observation.types';

export { isBlueskyFeedUrl } from './bluesky.api-parser.url-matcher';

export function parseBlueskyFeedResponse(body: unknown, sessionId: string): RawObservation[] {
  const feed = (body as Record<string, unknown>)?.feed;
  if (!Array.isArray(feed)) return [];

  const observations: RawObservation[] = [];
  for (const entry of feed) {
    const post = (entry as Record<string, unknown>)?.post as Record<string, unknown> | undefined;
    const obs = parsePostView(post, sessionId);
    if (obs) observations.push(obs);
  }
  return observations;
}

function parsePostView(
  post: Record<string, unknown> | undefined,
  sessionId: string
): RawObservation | null {
  if (!post) return null;

  // uri: "at://did:plc:XXXX/app.bsky.feed.post/RKEY" — the post id is the
  // trailing rkey. Store it RAW (un-hashed), mirroring the Twitter parser which
  // stores the raw numeric status id.
  const uri = post.uri as string | undefined;
  if (!uri) return null;
  const postId = uri.slice(uri.lastIndexOf('/') + 1);
  if (!postId) return null;

  const author = post.author as Record<string, unknown> | undefined;
  // author.did is the stable actor id (e.g. "did:plc:z72i7hdynmk6r22z27h6tvur").
  // Store it RAW/un-hashed — downstream pseudonymizes, exactly like Twitter.
  const authorId = author?.did as string | undefined;
  if (!authorId) return null;

  const record = post.record as Record<string, unknown> | undefined;
  const rawText = (record?.text as string) ?? '';

  // record.createdAt is the authored timestamp; fall back to indexedAt.
  const createdAt =
    (record?.createdAt as string | undefined) ?? (post.indexedAt as string | undefined);
  if (!createdAt) return null;

  const langs = record?.langs as string[] | undefined;
  const language = Array.isArray(langs) ? langs[0] : undefined;

  const embed = extractEmbed(post.embed as Record<string, unknown> | undefined);

  const obs: RawObservation = {
    platform: 'bluesky',
    platform_post_id: postId,
    platform_author_id: authorId,
    observed_at: new Date(createdAt).toISOString(),
    obs_type: 'post',
    raw_text: rawText,
    text_length: rawText.length,
    likes: (post.likeCount as number) ?? 0,
    reposts: (post.repostCount as number) ?? 0,
    replies: (post.replyCount as number) ?? 0,
    quotes: (post.quoteCount as number) ?? 0,
    views: 0,
    bookmarks: 0,
    hashtags: [],
    urls: [],
    media_count: 0,
    has_url: embed.hasUrl,
    has_media: embed.hasMedia,
    cascade_depth: 0,
    source_app: 'bsky.app',
    collector_session_id: sessionId,
  };

  if (language) obs.language = language;

  return obs;
}

interface EmbedBlock {
  hasMedia: boolean;
  hasUrl: boolean;
}

/**
 * Inspect the post's hydrated embed view. `$type` discriminates the embed kind:
 *   - app.bsky.embed.images#view          → images        → has_media
 *   - app.bsky.embed.video#view           → video         → has_media
 *   - app.bsky.embed.recordWithMedia#view → quote + media → has_media
 *   - app.bsky.embed.external#view        → external link → has_url
 */
function extractEmbed(embed: Record<string, unknown> | undefined): EmbedBlock {
  const type = embed?.$type as string | undefined;
  if (!type) return { hasMedia: false, hasUrl: false };

  const hasMedia =
    type.startsWith('app.bsky.embed.images') ||
    type.startsWith('app.bsky.embed.video') ||
    type.startsWith('app.bsky.embed.recordWithMedia');
  const hasUrl = type.startsWith('app.bsky.embed.external');

  return { hasMedia, hasUrl };
}
