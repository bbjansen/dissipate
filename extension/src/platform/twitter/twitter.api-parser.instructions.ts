/**
 * Normalise the many X GraphQL / REST response shapes to a flat instructions
 * array. The instructions array format is identical once we reach it; this
 * module's job is to find the right path through the nested response.
 *
 * Each branch represents a distinct endpoint family X has shipped over the
 * years: Home, Search, User, Detail, List, Generic, Explore, Community, etc.
 */

export function extractInstructions(body: unknown): unknown[] {
  if (!body || typeof body !== 'object') return [];
  const d = (body as Record<string, unknown>).data as Record<string, unknown> | undefined;
  if (!d) {
    return extractTopLevelInstructions(body);
  }

  const fromGraphql = extractGraphqlInstructions(d);
  if (fromGraphql) return fromGraphql;

  const fromTrending = extractTrendingInstructions(d);
  if (fromTrending) return fromTrending;

  const fromSingleTweet = extractSingleTweetInstructions(d);
  if (fromSingleTweet) return fromSingleTweet;

  // DEBUG: log data keys when no path matched
  console.log(
    '[DISSIPATE D_] extractInstructions: no match — data keys:',
    Object.keys(d as object),
    '| home keys:',
    Object.keys(((d as Record<string, unknown>).home as object) ?? {})
  );
  return [];
}

// ── GraphQL response shapes ────────────────────────────────────────────────

function extractGraphqlInstructions(d: Record<string, unknown>): unknown[] | null {
  // HomeTimeline / HomeLatestTimeline
  const home = d.home as Record<string, unknown> | undefined;
  if (home?.home_timeline_urt) {
    return ((home.home_timeline_urt as Record<string, unknown>).instructions as unknown[]) ?? [];
  }

  // SearchTimeline
  const search = d.search_by_raw_query as Record<string, unknown> | undefined;
  if (search?.search_timeline) {
    const tl = (search.search_timeline as Record<string, unknown>).timeline as
      | Record<string, unknown>
      | undefined;
    return (tl?.instructions as unknown[]) ?? [];
  }

  // UserTweets / UserTweetsAndReplies — multiple known response shapes
  const user = (d.user ?? d.user_by_screen_name ?? d.user_result) as
    | Record<string, unknown>
    | undefined;
  const userResult = (user?.result ?? user) as Record<string, unknown> | undefined;
  if (userResult?.timeline_v2) {
    const tl = (userResult.timeline_v2 as Record<string, unknown>).timeline as
      | Record<string, unknown>
      | undefined;
    return (tl?.instructions as unknown[]) ?? [];
  }
  // Newer variant: data.user.result.timeline
  if (userResult?.timeline) {
    const tl = userResult.timeline as Record<string, unknown>;
    return (tl?.instructions as unknown[]) ?? [];
  }

  // TweetDetail
  const detail = d.threaded_conversation_with_injections_v2 as Record<string, unknown> | undefined;
  if (detail) {
    return (detail.instructions as unknown[]) ?? [];
  }

  // ListLatestTweetsTimeline
  const list = d.list as Record<string, unknown> | undefined;
  if (list?.tweets_timeline) {
    const tl = (list.tweets_timeline as Record<string, unknown>).timeline as
      | Record<string, unknown>
      | undefined;
    return (tl?.instructions as unknown[]) ?? [];
  }

  // GenericTimelineById (Explore / trending tabs)
  const timelineById = d.timeline_by_id as Record<string, unknown> | undefined;
  if (timelineById?.timeline) {
    const tl = timelineById.timeline as Record<string, unknown>;
    return (tl.instructions as unknown[]) ?? [];
  }

  return null;
}

// ── Trending / Explore / Community shapes ──────────────────────────────────

function extractTrendingInstructions(d: Record<string, unknown>): unknown[] | null {
  // ExploreTrending / Explore / ExplorePage
  const explore = (d.explore_page ?? d.explore ?? d.explore_trending) as
    | Record<string, unknown>
    | undefined;
  if (explore?.timeline) {
    const tl = explore.timeline as Record<string, unknown>;
    return (tl.instructions as unknown[]) ?? [];
  }
  // Nested variant: data.trending.timeline
  const trending = d.trending as Record<string, unknown> | undefined;
  if (trending?.timeline) {
    const tl = trending.timeline as Record<string, unknown>;
    return (tl.instructions as unknown[]) ?? [];
  }
  // TrendTweets: data.trend.timeline
  const trend = d.trend as Record<string, unknown> | undefined;
  if (trend?.timeline) {
    const tl = trend.timeline as Record<string, unknown>;
    return (tl.instructions as unknown[]) ?? [];
  }
  // CommunityTweetsTimeline: data.communityResults.result.community_timeline.timeline
  const communityResults = d.communityResults as Record<string, unknown> | undefined;
  const communityResult = communityResults?.result as Record<string, unknown> | undefined;
  const communityTimeline = communityResult?.community_timeline as
    | Record<string, unknown>
    | undefined;
  if (communityTimeline?.timeline) {
    const tl = communityTimeline.timeline as Record<string, unknown>;
    return (tl.instructions as unknown[]) ?? [];
  }

  return null;
}

// ── Single-tweet endpoints ─────────────────────────────────────────────────

function extractSingleTweetInstructions(d: Record<string, unknown>): unknown[] | null {
  const tweetResult = d.tweetResult as Record<string, unknown> | undefined;
  if (!tweetResult?.result) return null;

  console.log(
    '[DISSIPATE D_] TweetResultByRestId matched — result typename:',
    (tweetResult.result as Record<string, unknown>).__typename
  );

  // Synthesise a minimal TimelineAddEntries instruction so the downstream
  // loop works for both bulk timeline and single-tweet endpoints.
  return [
    {
      type: 'TimelineAddEntries',
      entries: [
        {
          content: {
            entryType: 'TimelineTimelineItem',
            __typename: 'TimelineTimelineItem',
            itemContent: {
              itemType: 'TimelineTweet',
              __typename: 'TimelineTweet',
              tweet_results: { result: tweetResult.result },
            },
          },
        },
      ],
    },
  ];
}

// ── Top-level (legacy REST) shapes ─────────────────────────────────────────

function extractTopLevelInstructions(body: unknown): unknown[] {
  // REST v2 /guide response (explore/trending pages) — { timeline: { instructions } }
  const topTimeline = (body as Record<string, unknown>).timeline as
    | Record<string, unknown>
    | undefined;
  if (topTimeline?.instructions) {
    return (topTimeline.instructions as unknown[]) ?? [];
  }

  // Or wrapped in globalObjects: { tweets: {...}, users: {...} } — older format
  const globalObjects = (body as Record<string, unknown>).globalObjects as
    | Record<string, unknown>
    | undefined;
  if (globalObjects?.tweets) {
    const tweets = globalObjects.tweets as Record<string, Record<string, unknown>>;
    const entries = Object.values(tweets).map((tw) => ({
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

  console.log(
    '[DISSIPATE D_] extractInstructions: no data key in body — body keys:',
    Object.keys((body as object) ?? {})
  );
  return [];
}
