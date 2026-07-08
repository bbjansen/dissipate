import type { RawObservation, ObservationType } from '../../shared/types/observation.types';
import type {
  PlatformType,
  SelectorConfig,
  SelectorValidationResult,
} from '../../shared/types/platform.types';
import type { PlatformAdapter } from '../platform.contract';

import {
  REDDIT_FEED_ROOT_SELECTOR,
  REDDIT_THING_SELECTOR,
  REDDIT_AUTHOR_LINK_SELECTOR,
  REDDIT_TITLE_SELECTOR,
  REDDIT_COMMENTS_SELECTOR,
  REDDIT_SCORE_SELECTOR,
  REDDIT_AUTHOR_ATTR,
  REDDIT_FULLNAME_ATTR,
  REDDIT_TIMESTAMP_ATTR,
  REDDIT_SCORE_ATTR,
  REDDIT_COMMENTS_COUNT_ATTR,
  REDDIT_DOMAIN_ATTR,
  REDDIT_SUBREDDIT_ATTR,
} from './reddit.selectors';

const DEFAULT_SELECTORS: SelectorConfig = {
  platform: 'reddit',
  version: 1,
  feed_container: REDDIT_FEED_ROOT_SELECTOR,
  post_item: REDDIT_THING_SELECTOR,
  author_handle: REDDIT_AUTHOR_LINK_SELECTOR,
  author_id_attr: REDDIT_AUTHOR_ATTR,
  timestamp: REDDIT_TIMESTAMP_ATTR,
  text_body: REDDIT_TITLE_SELECTOR,
  like_count: REDDIT_SCORE_SELECTOR,
  repost_count: '',
  reply_count: REDDIT_COMMENTS_SELECTOR,
};

export class RedditAdapter implements PlatformAdapter {
  readonly platform: PlatformType = 'reddit';
  private selectors: SelectorConfig = { ...DEFAULT_SELECTORS };

  getFeedObserverConfig(): MutationObserverInit {
    return { childList: true, subtree: true, attributes: false };
  }

  extractObservation(element: Element): RawObservation | null {
    const thing = element.matches(this.selectors.post_item)
      ? element
      : element.querySelector(this.selectors.post_item);
    if (!thing) return null;

    // old.reddit.com carries the structured fields as data-* attributes on the
    // post container itself. Fall back to child text nodes when absent.
    const timestampMs = thing.getAttribute(this.selectors.timestamp ?? REDDIT_TIMESTAMP_ATTR);
    if (!timestampMs) return null;
    const parsedTs = Number(timestampMs);
    if (!Number.isFinite(parsedTs)) return null;

    const rawAuthor =
      thing.getAttribute(this.selectors.author_id_attr ?? REDDIT_AUTHOR_ATTR) ??
      thing.querySelector(this.selectors.author_handle)?.textContent?.trim() ??
      '';
    if (!rawAuthor) return null;

    // Post id: strip the "t3_" type prefix to store the raw base36 id, mirroring
    // how the Twitter adapter stores the raw numeric status id (not the fullname).
    const fullname = thing.getAttribute(REDDIT_FULLNAME_ATTR) ?? '';
    const rawPostId = fullname.replace(/^t3_/, '') || `${rawAuthor}-${timestampMs}`;

    const rawText = thing.querySelector(this.selectors.text_body)?.textContent?.trim() ?? '';

    const domain = thing.getAttribute(REDDIT_DOMAIN_ATTR) ?? '';
    const subreddit = thing.getAttribute(REDDIT_SUBREDDIT_ATTR) ?? '';
    // Self (text) posts have a domain of "self.<subreddit>"; anything else is a
    // link post that points at an external (or cross-reddit) URL.
    const isSelfPost = domain === `self.${subreddit}` || domain.startsWith('self.');
    const hasUrl = !isSelfPost && domain.length > 0;

    const obsType: ObservationType = 'post';

    return {
      platform: 'reddit',
      platform_post_id: rawPostId,
      platform_author_id: rawAuthor.toLowerCase(),
      observed_at: new Date(parsedTs).toISOString(),
      obs_type: obsType,
      raw_text: rawText,
      text_length: rawText.length,
      likes: this.parseAttrCount(thing, REDDIT_SCORE_ATTR, this.selectors.like_count),
      reposts: 0,
      replies: this.parseAttrCount(thing, REDDIT_COMMENTS_COUNT_ATTR, this.selectors.reply_count),
      quotes: 0,
      views: 0,
      bookmarks: 0,
      hashtags: [],
      urls: [],
      media_count: 0,
      has_url: hasUrl,
      has_media: false,
      cascade_depth: 0,
      source_app: 'old.reddit.com',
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
      author_handle: postEls.some(
        (el) =>
          el.hasAttribute(this.selectors.author_id_attr ?? REDDIT_AUTHOR_ATTR) ||
          !!el.querySelector(this.selectors.author_handle)
      ),
      timestamp: postEls.some((el) => el.hasAttribute(this.selectors.timestamp)),
      text_body: postEls.some((el) => !!el.querySelector(this.selectors.text_body)),
      like_count: postEls.some(
        (el) => el.hasAttribute(REDDIT_SCORE_ATTR) || !!el.querySelector(this.selectors.like_count)
      ),
    };

    return {
      platform: 'reddit',
      selector_version: this.selectors.version,
      feed_found: !!feedEl,
      posts_found_count: postEls.length,
      fields_matched: fields,
      first_failure: Object.entries(fields).find(([, v]) => !v)?.[0] ?? null,
      validated_at: new Date().toISOString(),
    };
  }

  /**
   * Reads a numeric engagement value, preferring the exact `data-*` attribute on
   * the post container and falling back to parsing the abbreviated text node.
   */
  private parseAttrCount(container: Element, attr: string, selector: string): number {
    const attrVal = container.getAttribute(attr);
    if (attrVal !== null) {
      const n = Number(attrVal);
      if (Number.isFinite(n)) return Math.trunc(n);
    }
    return this.parseCount(container, selector);
  }

  private parseCount(container: Element, selector: string): number {
    if (!selector) return 0;
    const text = container.querySelector(selector)?.textContent?.trim() ?? '0';
    const multipliers: Record<string, number> = { K: 1_000, M: 1_000_000, B: 1_000_000_000 };
    const match = text.match(/^([\d.]+)([KMB])?/i);
    if (!match) return 0;
    const base = parseFloat(match[1] ?? '0');
    const mult = multipliers[match[2]?.toUpperCase() ?? ''] ?? 1;
    return Math.round(base * mult);
  }
}
