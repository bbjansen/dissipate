import type { RawObservation, ObservationType } from '../../shared/types/observation.types';
import type {
  PlatformType,
  SelectorConfig,
  SelectorValidationResult,
} from '../../shared/types/platform.types';
import type { PlatformAdapter } from '../platform.contract';

import {
  TWITTER_FEED_ROOT_SELECTOR,
  TWITTER_ARTICLE_SELECTOR,
  TWITTER_AUTHOR_HANDLE_SELECTOR,
  TWITTER_TIMESTAMP_SELECTOR,
  TWITTER_TEXT_BODY_SELECTOR,
  TWITTER_LIKE_COUNT_SELECTOR,
  TWITTER_REPOST_COUNT_SELECTOR,
  TWITTER_REPLY_COUNT_SELECTOR,
  TWITTER_VIEW_COUNT_SELECTOR,
  TWITTER_MEDIA_CONTAINER_SELECTOR,
  TWITTER_SOCIAL_CONTEXT_SELECTOR,
  TWITTER_NESTED_QUOTE_SELECTOR,
  TWITTER_HASHTAG_LINKS_SELECTOR,
  TWITTER_URL_LINKS_SELECTOR,
} from './twitter.selectors';

const DEFAULT_SELECTORS: SelectorConfig = {
  platform: 'x_twitter',
  version: 1,
  feed_container: TWITTER_FEED_ROOT_SELECTOR,
  post_item: TWITTER_ARTICLE_SELECTOR,
  author_handle: TWITTER_AUTHOR_HANDLE_SELECTOR,
  timestamp: TWITTER_TIMESTAMP_SELECTOR,
  text_body: TWITTER_TEXT_BODY_SELECTOR,
  like_count: TWITTER_LIKE_COUNT_SELECTOR,
  repost_count: TWITTER_REPOST_COUNT_SELECTOR,
  reply_count: TWITTER_REPLY_COUNT_SELECTOR,
  view_count: TWITTER_VIEW_COUNT_SELECTOR,
  media_container: TWITTER_MEDIA_CONTAINER_SELECTOR,
  social_context: TWITTER_SOCIAL_CONTEXT_SELECTOR,
  nested_quote: TWITTER_NESTED_QUOTE_SELECTOR,
  hashtag_links: TWITTER_HASHTAG_LINKS_SELECTOR,
  url_links: TWITTER_URL_LINKS_SELECTOR,
};

export class TwitterAdapter implements PlatformAdapter {
  readonly platform: PlatformType = 'x_twitter';
  private selectors: SelectorConfig = { ...DEFAULT_SELECTORS };

  getFeedObserverConfig(): MutationObserverInit {
    return { childList: true, subtree: true, attributes: false };
  }

  extractObservation(element: Element): RawObservation | null {
    const article = element.matches(this.selectors.post_item)
      ? element
      : element.querySelector(this.selectors.post_item);
    if (!article) return null;

    const datetimeAttr = article.querySelector(this.selectors.timestamp)?.getAttribute('datetime');
    if (!datetimeAttr) return null;

    const rawHandle =
      article.querySelector(this.selectors.author_handle)?.textContent?.trim().replace(/^@/, '') ??
      '';
    if (!rawHandle) return null;

    const rawText = article.querySelector(this.selectors.text_body)?.textContent?.trim() ?? '';

    const hashtags = Array.from(article.querySelectorAll(this.selectors.hashtag_links ?? ''))
      .map((a) => a.textContent?.trim() ?? '')
      .filter(Boolean);

    const urls = Array.from(article.querySelectorAll(this.selectors.url_links ?? ''))
      .map((a) => (a as HTMLAnchorElement).href)
      .filter(Boolean);

    const isRepost =
      article
        .querySelector(this.selectors.social_context ?? '')
        ?.textContent?.toLowerCase()
        .includes('repost') ?? false;
    const hasNestedQuote = !!article.querySelector(this.selectors.nested_quote ?? '');
    const obsType: ObservationType = isRepost ? 'repost' : hasNestedQuote ? 'quote' : 'post';

    const postIdMatch = (
      article.querySelector('a[href*="/status/"]') as HTMLAnchorElement | null
    )?.href.match(/\/status\/(\d+)/);
    const rawPostId = postIdMatch?.[1] ?? `${rawHandle}-${datetimeAttr}`;

    const mediaEls = this.selectors.media_container
      ? article.querySelectorAll(this.selectors.media_container)
      : ([] as unknown as NodeListOf<Element>);

    return {
      platform: 'x_twitter',
      platform_post_id: rawPostId,
      platform_author_id: rawHandle.toLowerCase(),
      observed_at: datetimeAttr,
      obs_type: obsType,
      raw_text: rawText,
      text_length: rawText.length,
      likes: this.parseCount(article, this.selectors.like_count),
      reposts: this.parseCount(article, this.selectors.repost_count),
      replies: this.parseCount(article, this.selectors.reply_count),
      quotes: 0,
      views: this.parseCount(article, this.selectors.view_count ?? ''),
      bookmarks: 0,
      hashtags,
      urls,
      media_count: mediaEls.length,
      has_url: urls.length > 0,
      has_media: mediaEls.length > 0,
      cascade_depth: 0,
      collector_session_id: '',
    };
  }

  getSelectors(): SelectorConfig {
    return this.selectors;
  }

  updateSelectors(config: SelectorConfig): void {
    if (config.version <= this.selectors.version) return;
    this.selectors = { ...config };
  }

  validateSelectors(): SelectorValidationResult {
    const feedEl = document.querySelector(this.selectors.feed_container);
    const postEls = feedEl ? Array.from(feedEl.querySelectorAll(this.selectors.post_item)) : [];

    const fields: Record<string, boolean> = {
      feed_container: !!feedEl,
      post_item: postEls.length > 0,
      author_handle: postEls.some((el) => !!el.querySelector(this.selectors.author_handle)),
      timestamp: postEls.some((el) => !!el.querySelector(this.selectors.timestamp)),
      text_body: postEls.some((el) => !!el.querySelector(this.selectors.text_body)),
      like_count: postEls.some((el) => !!el.querySelector(this.selectors.like_count)),
    };

    return {
      platform: 'x_twitter',
      selector_version: this.selectors.version,
      feed_found: !!feedEl,
      posts_found_count: postEls.length,
      fields_matched: fields,
      first_failure: Object.entries(fields).find(([, v]) => !v)?.[0] ?? null,
      validated_at: new Date().toISOString(),
    };
  }

  private parseCount(container: Element, selector: string): number {
    if (!selector) return 0;
    const text = container.querySelector(selector)?.textContent?.trim() ?? '0';
    const multipliers: Record<string, number> = { K: 1_000, M: 1_000_000, B: 1_000_000_000 };
    const match = text.match(/^([\d.]+)([KMB])?$/i);
    if (!match) return 0;
    const base = parseFloat(match[1] ?? '0');
    const mult = multipliers[match[2]?.toUpperCase() ?? ''] ?? 1;
    return Math.round(base * mult);
  }
}
