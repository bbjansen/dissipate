/**
 * Stable DOM selectors for the old.reddit.com listing pages.
 *
 * old.reddit.com renders server-side HTML with stable class names and rich
 * `data-*` attributes on each post container (`div.thing.link`). Unlike the
 * modern React-based reddit.com, these markers are not obfuscated and have been
 * stable for years, which makes old.reddit.com the reliable collection surface.
 *
 * Most structured fields (author, id, subreddit, score, comment count,
 * timestamp, permalink, domain) are read directly from `data-*` attributes on
 * the post container rather than from child text nodes.
 */

/** The listing region that contains post "thing" containers. */
export const REDDIT_FEED_ROOT_SELECTOR = 'div#siteTable';

/** Individual link post containers inside the listing. */
export const REDDIT_THING_SELECTOR = 'div.thing.link';

/** Author link inside a post container (fallback for the data-author attribute). */
export const REDDIT_AUTHOR_LINK_SELECTOR = 'a.author';

/** Post title anchor — the primary text of a link/self post. */
export const REDDIT_TITLE_SELECTOR = 'a.title';

/** Comment-count anchor — fallback for the data-comments-count attribute. */
export const REDDIT_COMMENTS_SELECTOR = 'a.comments';

/** Score element — fallback for the data-score attribute. */
export const REDDIT_SCORE_SELECTOR = '.score.unvoted';

// ── Post-container data-* attribute names ────────────────────────────────────
// Read synchronously from the `div.thing.link` element itself.

/** data-author — the author username (e.g. "WorldNewsMods"). */
export const REDDIT_AUTHOR_ATTR = 'data-author';

/** data-fullname — the fully-qualified post id (e.g. "t3_1uqhumy"). */
export const REDDIT_FULLNAME_ATTR = 'data-fullname';

/** data-subreddit — the subreddit name without the "r/" prefix (e.g. "worldnews"). */
export const REDDIT_SUBREDDIT_ATTR = 'data-subreddit';

/** data-timestamp — post creation time in epoch MILLIseconds. */
export const REDDIT_TIMESTAMP_ATTR = 'data-timestamp';

/** data-score — the post score (net upvotes). */
export const REDDIT_SCORE_ATTR = 'data-score';

/** data-comments-count — the number of comments on the post. */
export const REDDIT_COMMENTS_COUNT_ATTR = 'data-comments-count';

/** data-permalink — the relative permalink to the post. */
export const REDDIT_PERMALINK_ATTR = 'data-permalink';

/** data-domain — the outbound domain; "self.<subreddit>" for text posts. */
export const REDDIT_DOMAIN_ATTR = 'data-domain';
