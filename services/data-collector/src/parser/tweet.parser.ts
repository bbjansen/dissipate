export type GraphQLEndpoint =
  | 'SearchTimeline'
  | 'UserTweets'
  | 'UserTweetsAndReplies'
  | 'HomeTimeline'
  | 'HomeLatestTimeline'
  | 'TweetDetail';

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
}

/* eslint-disable @typescript-eslint/no-explicit-any */

const TIMELINE_RESOLVERS: Record<GraphQLEndpoint, (data: any) => any> = {
  SearchTimeline: (d) => d?.data?.search_by_raw_query?.search_timeline?.timeline,
  UserTweets: (d) => d?.data?.user?.result?.timeline_v2?.timeline,
  UserTweetsAndReplies: (d) => d?.data?.user?.result?.timeline_v2?.timeline,
  HomeTimeline: (d) => d?.data?.home?.home_timeline_urt,
  HomeLatestTimeline: (d) => d?.data?.home?.home_timeline_urt,
  TweetDetail: (d) => d?.data?.threaded_conversation_with_injections_v2,
};

function stripHtml(html: string): string {
  return html.replace(/<[^>]*>/g, '').trim();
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

function parseOneTweet(result: any): RawTweet | null {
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
    const entries = instruction.entries ?? [];
    for (const entry of entries) {
      const results = extractTweetResults(entry);

      for (const result of results) {
        const tweet = parseOneTweet(result);
        if (tweet && !seenIds.has(tweet.restId)) {
          seenIds.add(tweet.restId);
          tweets.push(tweet);
        }

        const quotedResult = result.quoted_status_result?.result;
        if (quotedResult) {
          const quotedTweet = parseOneTweet(quotedResult);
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
      const tweet = parseOneTweet(result);
      if (tweet && !seenIds.has(tweet.restId)) {
        seenIds.add(tweet.restId);
        tweets.push(tweet);
      }
    }
  }

  return tweets;
}
