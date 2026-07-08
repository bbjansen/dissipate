/**
 * Mastodon (REST API) timeline parser.
 *
 * Mastodon timeline endpoints return a JSON ARRAY of `Status` entities
 * (https://docs.joinmastodon.org/entities/Status/). This module decodes each
 * Status into the canonical RawObservation our pipeline consumes, mapping
 * fields to MATCH the Bluesky / X parser exactly (raw un-hashed ids, downstream
 * handles pseudonymization).
 *
 * Decomposition:
 *   - mastodon.api-parser.url-matcher — isMastodonTimelineUrl predicate
 *   - mastodon.api-parser (this)      — parseMastodonTimelineResponse + status map
 *                                       + a pure stripHtml helper.
 */

import type { RawObservation } from '../../shared/types/observation.types';
import type { ObservationType } from '../../shared/types/platform.types';

export { isMastodonTimelineUrl } from './mastodon.api-parser.url-matcher';

/**
 * Convert a Mastodon `content` HTML string to plain text WITHOUT touching the
 * DOM (this runs in the page's MAIN world; injecting attacker-controlled HTML
 * into the DOM would be an XSS foot-gun). Pure and regex-based:
 *   1. Replace block-level closing tags with a space so words don't run
 *      together (e.g. `</p><p>` → " ").
 *   2. Strip all remaining tags.
 *   3. Decode the handful of named/numeric HTML entities Mastodon emits.
 *   4. Collapse whitespace and trim.
 */
export function stripHtml(html: string): string {
  if (!html) return '';

  const withoutTags = html
    // Insert a separator for block boundaries and line breaks so adjacent
    // words don't concatenate once tags are removed.
    .replace(/<\/(p|div|li|h[1-6]|blockquote)>/gi, ' ')
    .replace(/<br\s*\/?>/gi, ' ')
    // Strip every remaining tag.
    .replace(/<[^>]*>/g, '');

  const decoded = decodeEntities(withoutTags);

  return decoded.replace(/\s+/g, ' ').trim();
}

function decodeEntities(text: string): string {
  const NAMED: Record<string, string> = {
    '&amp;': '&',
    '&lt;': '<',
    '&gt;': '>',
    '&quot;': '"',
    '&apos;': "'",
    '&#39;': "'",
    '&nbsp;': ' ',
  };

  return (
    text
      .replace(/&(?:amp|lt|gt|quot|apos|#39|nbsp);/g, (m) => NAMED[m] ?? m)
      // Numeric decimal entities, e.g. &#8217;
      .replace(/&#(\d+);/g, (_m, code: string) => String.fromCodePoint(Number(code)))
      // Numeric hex entities, e.g. &#x2019;
      .replace(/&#x([0-9a-fA-F]+);/g, (_m, code: string) =>
        String.fromCodePoint(parseInt(code, 16))
      )
  );
}

export function parseMastodonTimelineResponse(body: unknown, sessionId: string): RawObservation[] {
  if (!Array.isArray(body)) return [];

  const observations: RawObservation[] = [];
  for (const entry of body) {
    const obs = parseStatus(entry as Record<string, unknown> | undefined, sessionId);
    if (obs) observations.push(obs);
  }
  return observations;
}

function parseStatus(
  status: Record<string, unknown> | undefined,
  sessionId: string
): RawObservation | null {
  if (!status) return null;

  // Status.id — store RAW / un-hashed, mirroring the other adapters.
  const id = status.id as string | undefined;
  if (!id) return null;

  const account = status.account as Record<string, unknown> | undefined;
  // account.id is the stable actor id on this instance. Store it RAW/un-hashed;
  // downstream pseudonymizes, exactly like Bluesky/Twitter.
  const authorId = account?.id as string | undefined;
  if (!authorId) return null;

  const createdAt = status.created_at as string | undefined;
  if (!createdAt) return null;

  const reblog = status.reblog as Record<string, unknown> | null | undefined;
  const inReplyToId = status.in_reply_to_id as string | null | undefined;

  // A boost (reblog !== null) is a repost; a status with in_reply_to_id set is a
  // reply; otherwise a plain post. Boost takes precedence over reply since a
  // boosted status is surfaced primarily as a repost in the timeline.
  //
  // For the content itself we read the INNER reblog when present (the boost
  // wrapper carries no content of its own — its `content` is empty and the real
  // text/counts live on the boosted status), otherwise the status directly.
  let obsType: ObservationType;
  let contentSource: Record<string, unknown>;
  if (reblog) {
    obsType = 'repost';
    contentSource = reblog;
  } else if (inReplyToId) {
    obsType = 'reply';
    contentSource = status;
  } else {
    obsType = 'post';
    contentSource = status;
  }

  const rawText = stripHtml((contentSource.content as string | undefined) ?? '');

  const language = (contentSource.language as string | null | undefined) ?? undefined;

  const mediaAttachments = contentSource.media_attachments;
  const hasMedia = Array.isArray(mediaAttachments) && mediaAttachments.length > 0;

  const card = contentSource.card as Record<string, unknown> | null | undefined;
  const hasUrl = !!card;

  const tags = contentSource.tags;
  const hashtags = Array.isArray(tags)
    ? (tags as Record<string, unknown>[])
        .map((t) => t?.name)
        .filter((n): n is string => typeof n === 'string')
    : [];

  const obs: RawObservation = {
    platform: 'mastodon',
    platform_post_id: id,
    platform_author_id: authorId,
    observed_at: new Date(createdAt).toISOString(),
    obs_type: obsType,
    raw_text: rawText,
    text_length: rawText.length,
    likes: (contentSource.favourites_count as number) ?? 0,
    reposts: (contentSource.reblogs_count as number) ?? 0,
    replies: (contentSource.replies_count as number) ?? 0,
    quotes: 0,
    views: 0,
    bookmarks: 0,
    hashtags,
    urls: [],
    media_count: 0,
    has_url: hasUrl,
    has_media: hasMedia,
    cascade_depth: 0,
    source_app: 'mastodon',
    collector_session_id: sessionId,
  };

  obs.language = language ?? 'und';

  return obs;
}
