import type { RawObservation } from '../../shared/types/observation.types';
import type { ObservationType } from '../../shared/types/platform.types';

// X GraphQL endpoint path segments that carry timeline data
const TIMELINE_PATH_SEGMENTS = [
  // Home
  'HomeTimeline',
  'HomeLatestTimeline',
  // Search
  'SearchTimeline',
  // Profiles
  'UserTweets',
  'UserTweetsAndReplies',
  'UserMedia',
  'Likes',
  // Single tweet
  'TweetDetail',
  'TweetResultByRestId',
  // Lists
  'ListLatestTweetsTimeline',
  // Bookmarks
  'Bookmarks',
  // Trending / Explore
  'GenericTimelineById',
  'ExploreTrending',
  'Explore',
  'ExplorePage',
  'ExplorePageQueryHomeTimeline',
  'TrendTweets',
  // Communities
  'CommunityTweetsTimeline',
  'CommunitiesTimelineQuery',
  // Notifications (GraphQL variant)
  'NotificationsTimeline',
];

export function isXTimelineUrl(url: string): boolean {
  // GraphQL endpoints — catch ALL graphql responses, filter by content in parser
  // This ensures we never miss renamed/new operations (trending uses various names)
  if (
    url.includes('/i/api/graphql/') ||
    url.includes('api.x.com/graphql/') ||
    url.includes('api.twitter.com/graphql/')
  ) {
    return true;
  }
  // REST API v2 endpoints (explore/trending/guide)
  if (url.includes('/i/api/2/') || url.includes('api.x.com/2/')) {
    return true;
  }
  // REST v1.1 endpoints (legacy trending, search)
  if (url.includes('/i/api/1.1/') || url.includes('api.x.com/1.1/')) {
    return url.includes('/statuses/') ||
           url.includes('/search/') ||
           url.includes('/trends/');
  }
  return false;
}

// Normalize any X GraphQL response shape to a flat instructions array.
// X uses slightly different nesting for each endpoint but the instructions
// format is identical once we reach it.
function extractInstructions(body: unknown): unknown[] {
  if (!body || typeof body !== 'object') return [];
  const d = (body as Record<string, unknown>).data as Record<string, unknown> | undefined;
  if (!d) return [];

  // HomeTimeline / HomeLatestTimeline
  const home = d.home as Record<string, unknown> | undefined;
  if (home?.home_timeline_urt) {
    return (
      ((home.home_timeline_urt as Record<string, unknown>).instructions as unknown[]) ?? []
    );
  }

  // SearchTimeline
  const search = d.search_by_raw_query as Record<string, unknown> | undefined;
  if (search?.search_timeline) {
    const tl = (search.search_timeline as Record<string, unknown>).timeline as
      | Record<string, unknown>
      | undefined;
    return ((tl?.instructions as unknown[]) ?? []);
  }

  // UserTweets / UserTweetsAndReplies — multiple known response shapes
  const user = (d.user ?? d.user_by_screen_name ?? d.user_result) as Record<string, unknown> | undefined;
  const userResult = (user?.result ?? user) as Record<string, unknown> | undefined;
  if (userResult?.timeline_v2) {
    const tl = (userResult.timeline_v2 as Record<string, unknown>).timeline as
      | Record<string, unknown>
      | undefined;
    return ((tl?.instructions as unknown[]) ?? []);
  }
  // Newer variant: data.user.result.timeline
  if (userResult?.timeline) {
    const tl = userResult.timeline as Record<string, unknown>;
    return ((tl?.instructions as unknown[]) ?? []);
  }

  // TweetDetail
  const detail = d.threaded_conversation_with_injections_v2 as
    | Record<string, unknown>
    | undefined;
  if (detail) {
    return ((detail.instructions as unknown[]) ?? []);
  }

  // ListLatestTweetsTimeline
  const list = d.list as Record<string, unknown> | undefined;
  if (list?.tweets_timeline) {
    const tl = (list.tweets_timeline as Record<string, unknown>).timeline as
      | Record<string, unknown>
      | undefined;
    return ((tl?.instructions as unknown[]) ?? []);
  }

  // GenericTimelineById (Explore / trending tabs)
  const timelineById = d.timeline_by_id as Record<string, unknown> | undefined;
  if (timelineById?.timeline) {
    const tl = timelineById.timeline as Record<string, unknown>;
    return ((tl.instructions as unknown[]) ?? []);
  }

  // ExploreTrending / Explore / ExplorePage
  const explore = (d.explore_page ?? d.explore ?? d.explore_trending) as Record<string, unknown> | undefined;
  if (explore?.timeline) {
    const tl = explore.timeline as Record<string, unknown>;
    return ((tl.instructions as unknown[]) ?? []);
  }
  // Nested variant: data.trending.timeline
  const trending = d.trending as Record<string, unknown> | undefined;
  if (trending?.timeline) {
    const tl = trending.timeline as Record<string, unknown>;
    return ((tl.instructions as unknown[]) ?? []);
  }
  // TrendTweets: data.trend.timeline
  const trend = d.trend as Record<string, unknown> | undefined;
  if (trend?.timeline) {
    const tl = trend.timeline as Record<string, unknown>;
    return ((tl.instructions as unknown[]) ?? []);
  }
  // CommunityTweetsTimeline: data.communityResults.result.community_timeline.timeline
  const communityResults = d.communityResults as Record<string, unknown> | undefined;
  const communityResult = communityResults?.result as Record<string, unknown> | undefined;
  const communityTimeline = communityResult?.community_timeline as Record<string, unknown> | undefined;
  if (communityTimeline?.timeline) {
    const tl = communityTimeline.timeline as Record<string, unknown>;
    return ((tl.instructions as unknown[]) ?? []);
  }

  // REST v2 /guide response (explore/trending pages)
  // These responses have a different structure: { timeline: { instructions: [...] } } at top level
  const topTimeline = (body as Record<string, unknown>).timeline as Record<string, unknown> | undefined;
  if (topTimeline?.instructions) {
    return ((topTimeline.instructions as unknown[]) ?? []);
  }
  // Or wrapped in globalObjects: { tweets: {...}, users: {...} } — older format
  const globalObjects = (body as Record<string, unknown>).globalObjects as Record<string, unknown> | undefined;
  if (globalObjects?.tweets) {
    // Convert globalObjects.tweets map to synthetic instructions
    const tweets = globalObjects.tweets as Record<string, Record<string, unknown>>;
    const entries = Object.values(tweets).map(tw => ({
      content: {
        entryType: 'TimelineTimelineItem',
        __typename: 'TimelineTimelineItem',
        itemContent: {
          itemType: 'TimelineTweet',
          __typename: 'TimelineTweet',
          tweet_results: { result: tw },
        },
      },
    }));
    return [{ type: 'TimelineAddEntries', entries }];
  }

  // TweetResultByRestId (single tweet lookup / quoted tweet pre-fetch)
  const tweetResult = d.tweetResult as Record<string, unknown> | undefined;
  if (tweetResult?.result) {
    console.log('[DISSIPATE D_] TweetResultByRestId matched — result typename:', (tweetResult.result as Record<string, unknown>).__typename);
    // This endpoint returns a single tweet, not instructions — synthesise
    // a minimal TimelineAddEntries instruction so the downstream loop works.
    return [{
      type: 'TimelineAddEntries',
      entries: [{
        content: {
          entryType: 'TimelineTimelineItem',
          __typename: 'TimelineTimelineItem',
          itemContent: {
            itemType: 'TimelineTweet',
            __typename: 'TimelineTweet',
            tweet_results: { result: tweetResult.result },
          },
        },
      }],
    }];
  }

  // DEBUG: log data keys when no path matched
  if (d) {
    console.log('[DISSIPATE D_] extractInstructions: no match — data keys:', Object.keys(d as object),
      '| home keys:', Object.keys((d as Record<string,unknown>).home as object ?? {}));
  } else {
    console.log('[DISSIPATE D_] extractInstructions: no data key in body — body keys:', Object.keys(body as object ?? {}));
  }
  return [];
}

function parseTweetResult(
  result: Record<string, unknown>,
  sessionId: string,
): RawObservation | null {
  // TweetWithVisibilityResults wraps the actual tweet one level deeper
  const tweet: Record<string, unknown> =
    result.__typename === 'TweetWithVisibilityResults'
      ? ((result.tweet as Record<string, unknown>) ?? result)
      : result;

  const legacy = tweet.legacy as Record<string, unknown> | undefined;
  if (!legacy) { console.log('[DISSIPATE D_pr] no legacy — tweet keys:', Object.keys(tweet)); return null; }

  const postId = (legacy.id_str ?? tweet.rest_id) as string | undefined;
  if (!postId) { console.log('[DISSIPATE D_pr] no postId'); return null; }

  const createdAt = legacy.created_at as string | undefined;
  if (!createdAt) { console.log('[DISSIPATE D_pr] no createdAt'); return null; }

  // Author — X migrated some user fields from `legacy` to `core` in newer API versions
  const userResult = (
    (tweet.core as Record<string, unknown>)?.user_results as Record<string, unknown>
  )?.result as Record<string, unknown> | undefined;
  const userLegacy = userResult?.legacy as Record<string, unknown> | undefined;
  const userCore = userResult?.core as Record<string, unknown> | undefined;
  const authorHandle = (userLegacy?.screen_name ?? userCore?.screen_name) as string | undefined;
  if (!authorHandle) { console.log('[DISSIPATE D_pr] no authorHandle — userResult keys:', Object.keys(userResult ?? {})); return null; }

  const fullText = ((legacy.full_text ?? legacy.text) as string) ?? '';

  // obs_type + interaction IDs
  let obsType: ObservationType = 'post';
  let replyToId: string | undefined;
  let repostOfId: string | undefined;
  if (legacy.retweeted_status_id_str) {
    obsType = 'repost';
    repostOfId = legacy.retweeted_status_id_str as string;
  } else if (legacy.in_reply_to_status_id_str) {
    obsType = 'reply';
    replyToId = legacy.in_reply_to_status_id_str as string;
  } else if (legacy.quoted_status_id_str) {
    obsType = 'quote';
    replyToId = legacy.quoted_status_id_str as string;
  }

  // Entities
  const entities = legacy.entities as Record<string, unknown> | undefined;
  const hashtags = (
    (entities?.hashtags as Array<Record<string, unknown>>) ?? []
  ).map(h => (h.text as string) ?? '').filter(Boolean);

  const urls = (
    (entities?.urls as Array<Record<string, unknown>>) ?? []
  ).map(u => (u.expanded_url as string) ?? '').filter(Boolean);

  const mediaCount = ((entities?.media as unknown[]) ?? []).length;

  const views = parseInt(
    ((tweet.views as Record<string, unknown>)?.count as string) ?? '0',
    10,
  );

  const accountCreatedAt = (userLegacy?.created_at ?? userCore?.created_at) as string | undefined;
  const lang = legacy.lang as string | undefined;
  const followersCount = (userLegacy?.followers_count ?? userCore?.followers_count) as number | undefined;
  const followingCount = (userLegacy?.friends_count ?? userCore?.friends_count) as number | undefined;
  const userLocation = (userLegacy?.location as string | undefined) || undefined;

  // Source app (e.g. "Twitter Web App", "TweetDeck") — valuable for bot detection
  // X's legacy.source is an HTML string like '<a href="...">Twitter Web App</a>'
  const rawSource = (legacy.source as string) ?? '';
  const sourceMatch = rawSource.match(/>([^<]+)</);
  const sourceApp = sourceMatch ? sourceMatch[1] : (rawSource || undefined);

  // Conversation thread ID
  const conversationId = legacy.conversation_id_str as string | undefined;

  // Possibly sensitive flag
  const possiblySensitive = legacy.possibly_sensitive as boolean | undefined;

  // Media keys + CDN URLs for fingerprinting, stego analysis, and CLIP embeddings
  const extMedia = (legacy.extended_entities as Record<string, unknown>)?.media as Array<Record<string, unknown>> | undefined;
  const mediaKeys = (extMedia ?? [])
    .map(m => (m.media_key ?? m.id_str) as string | undefined)
    .filter(Boolean) as string[];
  const mediaUrls = (extMedia ?? [])
    .map(m => (m.media_url_https ?? m.media_url) as string | undefined)
    .filter(Boolean) as string[];

  const obs: RawObservation = {
    platform: 'x_twitter',
    platform_post_id: postId,
    platform_author_id: authorHandle.toLowerCase(),
    observed_at: new Date(createdAt).toISOString(),
    obs_type: obsType,
    raw_text: fullText,
    text_length: fullText.length,
    likes: (legacy.favorite_count as number) ?? 0,
    reposts: (legacy.retweet_count as number) ?? 0,
    replies: (legacy.reply_count as number) ?? 0,
    quotes: (legacy.quote_count as number) ?? 0,
    views: Number.isNaN(views) ? 0 : views,
    bookmarks: (legacy.bookmark_count as number) ?? 0,
    hashtags,
    urls,
    media_count: mediaCount,
    has_url: urls.length > 0,
    has_media: mediaCount > 0,
    cascade_depth: legacy.in_reply_to_status_id_str ? 1 : 0,
    collector_session_id: sessionId,
  };

  if (lang) obs.language = lang;
  if (replyToId) obs.reply_to_id = replyToId;
  if (repostOfId) obs.repost_of_id = repostOfId;
  if (conversationId) obs.conversation_id = conversationId;
  if (sourceApp) obs.source_app = sourceApp;
  if (possiblySensitive != null) obs.possibly_sensitive = possiblySensitive;
  if (mediaKeys.length > 0) obs.media_keys = mediaKeys;
  if (mediaUrls.length > 0) obs.media_urls = mediaUrls;
  if (accountCreatedAt) obs.account_creation_date = new Date(accountCreatedAt).toISOString();
  if (followersCount !== undefined) obs.followers = followersCount;
  if (followingCount !== undefined) obs.following = followingCount;
  if (userLocation) obs.location = userLocation;

  return obs;
}

function extractTweetResultFromItemContent(
  itemContent: Record<string, unknown>,
): Record<string, unknown> | null {
  const itemType = (itemContent.itemType ?? itemContent.__typename) as string | undefined;
  console.log('[DISSIPATE D_ic] itemType:', itemContent.itemType, '__typename:', itemContent.__typename);
  if (itemType !== 'TimelineTweet') return null;
  return (
    (itemContent.tweet_results as Record<string, unknown>)?.result as
      | Record<string, unknown>
      | undefined
  ) ?? null;
}

export function parseXTimelineResponse(
  body: unknown,
  sessionId: string,
): RawObservation[] {
  const instructions = extractInstructions(body);
  const observations: RawObservation[] = [];

  for (const raw of instructions) {
    const instruction = raw as Record<string, unknown>;

    if (instruction.type === 'TimelineAddEntries') {
      const entries = (instruction.entries as Array<Record<string, unknown>>) ?? [];
      for (const entry of entries) {
        const content = entry.content as Record<string, unknown> | undefined;
        if (!content) continue;

        const contentType = (content.entryType ?? content.__typename) as string | undefined;
        console.log('[DISSIPATE D_] entry typename:', content.__typename, 'entryType:', content.entryType);

        if (contentType === 'TimelineTimelineItem') {
          const ic = content.itemContent as Record<string, unknown> | undefined;
          if (!ic) continue;
          const result = extractTweetResultFromItemContent(ic);
          if (result) {
            const obs = parseTweetResult(result, sessionId);
            if (obs) observations.push(obs);
          }
        }

        if (contentType === 'TimelineTimelineModule') {
          const items = (content.items as Array<Record<string, unknown>>) ?? [];
          for (const moduleItem of items) {
            const ic = (moduleItem.item as Record<string, unknown>)
              ?.itemContent as Record<string, unknown> | undefined;
            if (!ic) continue;
            const result = extractTweetResultFromItemContent(ic);
            if (result) {
              const obs = parseTweetResult(result, sessionId);
              if (obs) observations.push(obs);
            }
          }
        }
      }
    }

    // Pinned entry (single)
    if (instruction.type === 'TimelinePinEntry') {
      const entry = instruction.entry as Record<string, unknown> | undefined;
      const content = entry?.content as Record<string, unknown> | undefined;
      const ic = content?.itemContent as Record<string, unknown> | undefined;
      if (ic) {
        const result = extractTweetResultFromItemContent(ic);
        if (result) {
          const obs = parseTweetResult(result, sessionId);
          if (obs) observations.push(obs);
        }
      }
    }
  }

  return observations;
}
