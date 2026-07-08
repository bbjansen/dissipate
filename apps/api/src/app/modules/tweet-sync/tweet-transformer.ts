export interface RawObservation {
  platform: string;
  post_id: string;
  author_id: string;
  observed_at: Date;
  obs_type: 'post' | 'reply' | 'repost' | 'quote';
  raw_text: string | null;
  text_length: number;
  language: string | null;
  likes: number;
  reposts: number;
  replies: number;
  quotes: number;
  views: number;
  hashtags: string[];
  urls: string[];
  media_urls: string[];
  media_count: number;
  has_url: boolean;
  has_media: boolean;
  source_app: string | null;
  conversation_id: string | null;
  reply_to_id: string | null;
  repost_of_id: string | null;
  cascade_depth: number;
  possibly_sensitive: boolean;
  account_creation_date: Date | null;
  followers: number | null;
  following: number | null;
}

export interface XApiMedia {
  media_key: string;
  url?: string;
  preview_image_url?: string;
  type: string;
}

export interface XApiUser {
  id: string;
  username: string;
  created_at?: string | undefined;
  public_metrics?: {
    followers_count: number;
    following_count: number;
    tweet_count: number;
    listed_count: number;
  };
}

export interface XApiReferencedTweet {
  type: 'retweeted' | 'quoted' | 'replied_to';
  id: string;
}

export interface XApiTweet {
  id: string;
  text: string;
  author_id: string;
  created_at: string;
  conversation_id?: string;
  in_reply_to_user_id?: string;
  referenced_tweets?: XApiReferencedTweet[];
  source?: string;
  lang?: string;
  possibly_sensitive?: boolean;
  public_metrics?: {
    like_count: number;
    retweet_count: number;
    reply_count: number;
    quote_count: number;
    impression_count?: number;
  };
  entities?: {
    hashtags?: { tag: string }[];
    urls?: { expanded_url: string }[];
  };
  attachments?: {
    media_keys?: string[];
  };
}

export interface XApiIncludes {
  media?: XApiMedia[];
  users?: XApiUser[];
  tweets?: XApiTweet[];
}

import { Injectable } from '@nestjs/common';

@Injectable()
export class TweetTransformer {
  transform(tweet: XApiTweet, author: XApiUser, includes?: XApiIncludes): RawObservation {
    const obsType = this.detectObsType(tweet);
    const referencedTweetId = this.getReferencedTweetId(tweet, obsType);
    const mediaUrls = this.resolveMediaUrls(tweet, includes);
    const hashtags = tweet.entities?.hashtags?.map((h) => h.tag) ?? [];
    const urls = tweet.entities?.urls?.map((u) => u.expanded_url) ?? [];
    const metrics = tweet.public_metrics;

    return {
      platform: 'x_twitter',
      post_id: tweet.id,
      author_id: tweet.author_id,
      observed_at: new Date(tweet.created_at),
      obs_type: obsType,
      raw_text: obsType === 'repost' ? null : tweet.text,
      text_length: tweet.text.length,
      language: tweet.lang ?? null,
      likes: metrics?.like_count ?? 0,
      reposts: metrics?.retweet_count ?? 0,
      replies: metrics?.reply_count ?? 0,
      quotes: metrics?.quote_count ?? 0,
      views: metrics?.impression_count ?? 0,
      hashtags,
      urls,
      media_urls: mediaUrls,
      media_count: mediaUrls.length,
      has_url: urls.length > 0,
      has_media: mediaUrls.length > 0,
      source_app: tweet.source ?? null,
      conversation_id: tweet.conversation_id ?? null,
      reply_to_id: obsType === 'reply' ? referencedTweetId : null,
      repost_of_id: obsType === 'repost' ? referencedTweetId : null,
      cascade_depth: this.computeCascadeDepth(tweet, obsType),
      possibly_sensitive: tweet.possibly_sensitive ?? false,
      account_creation_date: author.created_at ? new Date(author.created_at) : null,
      followers: author.public_metrics?.followers_count ?? null,
      following: author.public_metrics?.following_count ?? null,
    };
  }

  private detectObsType(tweet: XApiTweet): RawObservation['obs_type'] {
    const refs = tweet.referenced_tweets;
    if (!refs || refs.length === 0) return 'post';

    for (const ref of refs) {
      if (ref.type === 'retweeted') return 'repost';
    }
    for (const ref of refs) {
      if (ref.type === 'quoted') return 'quote';
    }
    for (const ref of refs) {
      if (ref.type === 'replied_to') return 'reply';
    }

    return 'post';
  }

  private getReferencedTweetId(
    tweet: XApiTweet,
    obsType: RawObservation['obs_type']
  ): string | null {
    const refs = tweet.referenced_tweets;
    if (!refs || refs.length === 0) return null;

    const typeMap: Record<string, XApiReferencedTweet['type']> = {
      repost: 'retweeted',
      quote: 'quoted',
      reply: 'replied_to',
    };

    const targetType = typeMap[obsType];
    if (!targetType) return null;

    const match = refs.find((r) => r.type === targetType);
    return match?.id ?? null;
  }

  private resolveMediaUrls(tweet: XApiTweet, includes?: XApiIncludes): string[] {
    const mediaKeys = tweet.attachments?.media_keys;
    if (!mediaKeys || mediaKeys.length === 0) return [];
    if (!includes?.media) return [];

    const mediaMap = new Map<string, string>();
    for (const m of includes.media) {
      const url = m.url ?? m.preview_image_url;
      if (url) {
        mediaMap.set(m.media_key, url);
      }
    }

    const resolved: string[] = [];
    for (const key of mediaKeys) {
      const url = mediaMap.get(key);
      if (url) resolved.push(url);
    }
    return resolved;
  }

  private computeCascadeDepth(tweet: XApiTweet, obsType: RawObservation['obs_type']): number {
    if (obsType === 'post') return 0;
    if (obsType === 'reply') return 1;
    if (obsType === 'quote') return 1;
    if (obsType === 'repost') return 1;
    return 0;
  }
}
