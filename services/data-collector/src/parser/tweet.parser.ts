export type GraphQLEndpoint =
  | 'SearchTimeline'
  | 'UserTweets'
  | 'UserTweetsAndReplies'
  | 'HomeTimeline'
  | 'HomeLatestTimeline'
  | 'TweetDetail'
  | 'FollowersTimeline'
  | 'FollowingTimeline';

export type ObsType = 'post' | 'reply' | 'repost' | 'quote';

export interface RawTweet {
  restId: string;
  authorRestId: string;
  authorScreenName: string;
  authorCreatedAt: string;
  authorFollowers: number;
  authorFollowing: number;
  fullText: string;
  createdAt: string;
  lang: string;
  conversationId: string | null;
  inReplyToStatusId: string | null;
  repostOfId: string | null;
  favoriteCount: number;
  retweetCount: number;
  replyCount: number;
  quoteCount: number;
  bookmarkCount: number;
  viewCount: number;
  possiblySensitive: boolean;
  hashtags: string[];
  urls: string[];
  mediaKeys: string[];
  mediaCount: number;
  sourceApp: string;
  obsType: ObsType;
  isPromoted: boolean;
  promotedMetadata: Record<string, unknown> | null;
  adjacentAboveId: string | null;
  adjacentBelowId: string | null;
}

/* eslint-disable @typescript-eslint/no-explicit-any */

const TIMELINE_RESOLVERS: Record<GraphQLEndpoint, (data: any) => any> = {
  SearchTimeline: (d) => d?.data?.search_by_raw_query?.search_timeline?.timeline,
  UserTweets: (d) => d?.data?.user?.result?.timeline_v2?.timeline,
  UserTweetsAndReplies: (d) => d?.data?.user?.result?.timeline_v2?.timeline,
  HomeTimeline: (d) => d?.data?.home?.home_timeline_urt,
  HomeLatestTimeline: (d) => d?.data?.home?.home_timeline_urt,
  TweetDetail: (d) => d?.data?.threaded_conversation_with_injections_v2,
  FollowersTimeline: (d) => d?.data?.user?.result?.timeline?.timeline,
  FollowingTimeline: (d) => d?.data?.user?.result?.timeline?.timeline,
};

function stripHtml(html: string): string {
  return html.replace(/<[^>]*>/g, '').trim();
}

/** Extract the tweet rest_id from an entry without fully parsing it. */
function peekRestId(entry: any): string | null {
  const result =
    entry?.content?.itemContent?.tweet_results?.result ??
    entry?.content?.tweetResult?.result;
  if (!result) return null;
  // Handle TweetWithVisibilityResults wrapper
  const tweet = result.__typename === 'TweetWithVisibilityResults' ? result.tweet : result;
  return tweet?.rest_id ?? null;
}

/** Check if an entry is a promoted/ad tweet. */
function isPromotedEntry(entry: any): boolean {
  const entryId: string = entry?.entryId ?? '';
  if (entryId.startsWith('promoted-tweet-') || entryId.startsWith('promotedTweet-')) {
    return true;
  }
  const ic = entry?.content?.itemContent;
  if (ic?.promotedMetadata) return true;
  return false;
}

/** Extract promotedMetadata from an entry. */
function getPromotedMetadata(entry: any): Record<string, unknown> | null {
  const ic = entry?.content?.itemContent;
  return ic?.promotedMetadata ?? null;
}

function extractTweetResults(entry: any): any[] {
  const content = entry?.content;
  if (!content) return [];

  if (content.itemContent?.tweet_results?.result) {
    return [content.itemContent.tweet_results.result];
  }

  if (content.tweetResult?.result) {
    return [content.tweetResult.result];
  }

  if (content.items && Array.isArray(content.items)) {
    const results: any[] = [];
    for (const item of content.items) {
      const r = item?.item?.itemContent?.tweet_results?.result;
      if (r) results.push(r);
    }
    return results;
  }

  return [];
}

function parseOneTweet(
  result: any,
  promoted: boolean,
  promotedMeta: Record<string, unknown> | null,
  aboveId: string | null,
  belowId: string | null,
): RawTweet | null {
  if (result.__typename === 'TweetWithVisibilityResults') {
    result = result.tweet;
  }

  if (result.__typename !== 'Tweet') return null;
  if (!result.rest_id) return null;

  const legacy = result.legacy;
  if (!legacy) return null;

  const userResult = result.core?.user_results?.result;
  const userLegacy = userResult?.legacy;
  const userCore = userResult?.core;
  if (!userResult || !userLegacy || !userResult.rest_id) return null;

  const entities = legacy.entities ?? {};
  const hashtags = (entities.hashtags ?? []).map((h: any) => h.text);
  const urls = (entities.urls ?? []).map((u: any) => u.expanded_url);
  const media = entities.media ?? [];
  const mediaKeys = media.map((m: any) => m.media_key).filter(Boolean);

  const fullText =
    result.note_tweet?.note_tweet_results?.result?.text ?? legacy.full_text ?? '';

  const retweetedResult = legacy.retweeted_status_result?.result;
  const quotedResult = result.quoted_status_result?.result;
  const inReplyToStatusId = legacy.in_reply_to_status_id_str ?? null;
  const conversationId = legacy.conversation_id_str ?? null;
  let obsType: ObsType = 'post';
  let repostOfId: string | null = null;

  if (retweetedResult) {
    obsType = 'repost';
    repostOfId = retweetedResult.rest_id ?? null;
  } else if (quotedResult) {
    obsType = 'quote';
  } else if (inReplyToStatusId) {
    obsType = 'reply';
  } else if (conversationId && conversationId !== result.rest_id) {
    obsType = 'reply';
  }

  const authorScreenName = userCore?.screen_name ?? userLegacy.screen_name ?? '';
  const authorCreatedAt = userCore?.created_at ?? userLegacy.created_at ?? '';

  return {
    restId: result.rest_id,
    authorRestId: userResult.rest_id,
    authorScreenName,
    authorCreatedAt,
    authorFollowers: userLegacy.followers_count ?? 0,
    authorFollowing: userLegacy.friends_count ?? 0,
    fullText,
    createdAt: legacy.created_at,
    lang: legacy.lang ?? 'und',
    conversationId,
    inReplyToStatusId,
    repostOfId,
    favoriteCount: legacy.favorite_count ?? 0,
    retweetCount: legacy.retweet_count ?? 0,
    replyCount: legacy.reply_count ?? 0,
    quoteCount: legacy.quote_count ?? 0,
    bookmarkCount: legacy.bookmark_count ?? 0,
    viewCount: parseInt(result.views?.count ?? '0', 10) || 0,
    possiblySensitive: legacy.possibly_sensitive ?? false,
    hashtags,
    urls,
    mediaKeys,
    mediaCount: media.length,
    sourceApp: legacy.source ? stripHtml(legacy.source) : '',
    obsType,
    isPromoted: promoted,
    promotedMetadata: promotedMeta,
    adjacentAboveId: aboveId,
    adjacentBelowId: belowId,
  };
}

export function parseTweetsFromResponse(
  responseJson: unknown,
  endpoint: GraphQLEndpoint,
): RawTweet[] {
  const resolver = TIMELINE_RESOLVERS[endpoint];
  const timeline = resolver(responseJson);
  if (!timeline) return [];

  const instructions = timeline.instructions ?? [];
  const tweets: RawTweet[] = [];
  const seenIds = new Set<string>();

  for (const instruction of instructions) {
    const entries: any[] = instruction.entries ?? [];

    for (let i = 0; i < entries.length; i++) {
      const entry = entries[i];
      const promoted = isPromotedEntry(entry);
      const promotedMeta = promoted ? getPromotedMetadata(entry) : null;

      // Look up adjacent tweet IDs for ad context
      const aboveId = i > 0 ? peekRestId(entries[i - 1]) : null;
      const belowId = i < entries.length - 1 ? peekRestId(entries[i + 1]) : null;

      const results = extractTweetResults(entry);

      for (const result of results) {
        const tweet = parseOneTweet(result, promoted, promotedMeta, aboveId, belowId);
        if (tweet && !seenIds.has(tweet.restId)) {
          seenIds.add(tweet.restId);
          tweets.push(tweet);
        }

        const quotedResult = result.quoted_status_result?.result;
        if (quotedResult) {
          const quotedTweet = parseOneTweet(quotedResult, false, null, null, null);
          if (quotedTweet && !seenIds.has(quotedTweet.restId)) {
            seenIds.add(quotedTweet.restId);
            tweets.push(quotedTweet);
          }
        }
      }
    }

    const moduleItems = instruction.moduleItems ?? [];
    for (const item of moduleItems) {
      const result = item?.item?.itemContent?.tweet_results?.result;
      if (!result) continue;
      const tweet = parseOneTweet(result, false, null, null, null);
      if (tweet && !seenIds.has(tweet.restId)) {
        seenIds.add(tweet.restId);
        tweets.push(tweet);
      }
    }
  }

  return tweets;
}
