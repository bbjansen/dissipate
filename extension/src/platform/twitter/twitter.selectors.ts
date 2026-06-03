/**
 * Stable DOM selectors for the X / Twitter feed.
 *
 * data-testid attributes are stable across X/Twitter builds — Twitter's own
 * test suite references them. Class names are NOT used; they are obfuscated
 * and change frequently.
 */

/** The primary column feed region that contains tweet articles. */
export const TWITTER_FEED_ROOT_SELECTOR =
  'div[data-testid="primaryColumn"] section[role="region"]';

/** Individual tweet article elements inside the feed. */
export const TWITTER_ARTICLE_SELECTOR = 'article[data-testid="tweet"]';

/** Display-name + handle container for the post author. */
export const TWITTER_AUTHOR_HANDLE_SELECTOR =
  'div[data-testid="User-Name"] a[href*="/"] span';

/** ISO 8601 timestamp element. */
export const TWITTER_TIMESTAMP_SELECTOR = 'time[datetime]';

/** The main text body of a tweet. */
export const TWITTER_TEXT_BODY_SELECTOR = 'div[data-testid="tweetText"]';

/** Like count element. */
export const TWITTER_LIKE_COUNT_SELECTOR =
  'div[data-testid="like"] span[data-testid="app-text-transition-container"]';

/** Repost (retweet) count element. */
export const TWITTER_REPOST_COUNT_SELECTOR =
  'div[data-testid="retweet"] span[data-testid="app-text-transition-container"]';

/** Reply count element. */
export const TWITTER_REPLY_COUNT_SELECTOR =
  'div[data-testid="reply"] span[data-testid="app-text-transition-container"]';

/** View count element. */
export const TWITTER_VIEW_COUNT_SELECTOR = 'div[data-testid="views"] span';

/** Media card and photo container. */
export const TWITTER_MEDIA_CONTAINER_SELECTOR =
  'div[data-testid="card.wrapper"], div[data-testid="tweetPhoto"]';

/** Social context label (e.g. "Reposted by"). */
export const TWITTER_SOCIAL_CONTEXT_SELECTOR = 'div[data-testid="socialContext"]';

/** Nested quote tweet — a tweet embedded inside another tweet. */
export const TWITTER_NESTED_QUOTE_SELECTOR =
  'div[data-testid="tweet"] div[data-testid="tweet"]';

/** Hashtag anchor links inside a tweet. */
export const TWITTER_HASHTAG_LINKS_SELECTOR = 'a[href*="/hashtag/"]';

/** Shortened t.co URL links inside a tweet. */
export const TWITTER_URL_LINKS_SELECTOR = 'a[href*="t.co"]';
