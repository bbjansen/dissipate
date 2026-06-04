# 014 — Platform Adapter Design: DOM Structures, ToS Constraints & Field Extraction

**Date**: 2026-05-17
**Status**: Active
**Tags**: `platform-adapter`, `DOM`, `terms-of-service`, `scraping`, `field-extraction`, `content-scripts`

---

## Context

Each social media platform presents its feed through a different DOM structure, uses different mechanisms for dynamic content loading, and enforces different terms of service around automated data collection. This document covers the per-platform DOM patterns, the terms-of-service risk landscape for browser-based collection, selector fragility patterns, and how the adapter interface should be structured to insulate the rest of the pipeline from platform-specific changes.

## 1. Terms of Service Risk Landscape

### Key Finding

**Browser extension collection of publicly visible feed data by an opted-in human user is legally distinct from automated scraping. Courts have repeatedly found that collection of publicly posted data does not violate the CFAA (Computer Fraud and Abuse Act); the EU has no equivalent prohibition. ToS are civil contracts enforceable through account termination, not criminal law.**

### Legal Precedent (US)

**hiQ Labs v. LinkedIn (9th Circuit, 2022 remand)**

- Public LinkedIn profiles are publicly accessible; scraping public data does not violate the CFAA
- Court affirmed that collecting publicly available data does not constitute "unauthorized access"
- Directly applicable to Dissipate: extension users are visiting these platforms as legitimate users; the extension reads what is rendered to the user

**Van Buren v. United States (Supreme Court, 2021)**

- CFAA's "exceeds authorized access" clause applies to obtaining data the user has no right to obtain, not to using data in ways the site disallows
- Limits CFAA reach for ToS violations

**Note**: These decisions apply in the US. EU law does not have a direct CFAA equivalent; GDPR governs data processing, not collection of publicly posted content.

### Platform ToS Landscape

| Platform  | ToS stance on scraping                                               | Risk level                    | Key provisions                                           |
| --------- | -------------------------------------------------------------------- | ----------------------------- | -------------------------------------------------------- |
| X/Twitter | Prohibits scraping; API required for programmatic access             | **High** (active enforcement) | Terms §4(a): "scraping" prohibited without prior consent |
| Reddit    | Prohibits automated scraping; API required; API now paid (June 2023) | **High**                      | User Agreement §4                                        |
| Facebook  | Explicit prohibition on automated collection                         | **High** (active enforcement) | ToS §3.2: "automated data collection tools" prohibited   |
| Instagram | Same as Facebook (Meta)                                              | **High**                      |                                                          |
| TikTok    | Prohibits scraping; Developer ToS required for API                   | **High**                      | Terms of Service §5                                      |
| Bluesky   | No scraping prohibition; AT Protocol is fully open                   | **Very Low**                  | Public API, no ToS restriction                           |
| Mastodon  | No scraping prohibition; ActivityPub is open standard                | **Very Low**                  | Instance-level, publicly open                            |
| YouTube   | ToS §5.B prohibits automated collection; API required                | **Medium**                    | Developer policies required for API                      |
| Telegram  | Web access is not prohibited; MTProto API has rate limits            | **Low-Medium**                |                                                          |

### Dissipate's Risk Mitigation

The legal risk profile is mitigated by the extension model in several ways:

1. **Human-operated collection**: the extension runs in the context of a real user's browser session. The user is already authorized to see the content. This is not autonomous bot crawling.
2. **No API terms violation**: Dissipate does not call platform APIs. Content scripts read from the DOM, which is the same rendering layer the user sees.
3. **Rate limiting by human behavior**: collection rate is bounded by how fast a human scrolls a feed — far below scraping thresholds that trigger platform detection.
4. **Opt-in, pseudonymized**: users consent; data is pseudonymized before leaving the device.
5. **Public interest research framing**: analogous to Ad Observer and NYU Ad Observatory, which operated under academic and public interest framing. Meta disabled researcher accounts (2021-2023) but did not pursue legal action.

**Residual risk**: Platform account termination for users the platform identifies as running Dissipate. Minimized by: not making API calls from the extension, not sending unusual traffic patterns to platform servers, operating within normal human scroll-speed collection rates.

## 2. X/Twitter DOM Structure

### Key Finding

**Twitter's DOM is heavily obfuscated with dynamically generated class names that change on every build. Stable selectors must target data attributes and ARIA roles rather than class names.**

### Feed Structure

Twitter's single-page React app renders feeds inside a scrollable container:

```
div[data-testid="primaryColumn"]
  section[role="region"]
    div[data-testid="cellInnerDiv"]          <- outer tweet wrapper
      article[data-testid="tweet"]           <- the tweet itself
        div[data-testid="User-Name"]         <- author display name + handle
        time[datetime]                       <- post timestamp (ISO 8601)
        div[data-testid="tweetText"]         <- tweet text content
        div[data-testid="like"]              <- like button + count
        div[data-testid="retweet"]           <- retweet button + count
        div[data-testid="reply"]             <- reply button + count
        div[data-testid="views"]             <- view count
        div[data-testid="card.wrapper"]      <- link preview / media card
```

`data-testid` attributes are relatively stable across builds (they are used by Twitter's own test suite). Class names are NOT stable.

### Author ID Extraction

Twitter does not embed the numeric user ID in the feed DOM. The author handle (`@username`) is extractable from the DOM; the numeric user ID requires an API call. For Dissipate: use the HMAC of the lowercase `@handle` as the pseudonymized author identifier (consistent across sessions).

### Timestamp Extraction

```typescript
const timeEl = article.querySelector('time[datetime]');
const observedAt = timeEl ? new Date(timeEl.getAttribute('datetime')!) : null;
```

### Repost/Reply Detection

Retweets render as a modified article with a "repost" indicator above the tweet:

```
div[data-testid="socialContext"]
  span containing "reposted" text  <- indicates this is a retweet
```

Quote tweets contain the original tweet embedded inside the article:

```
article[data-testid="tweet"]
  ...
  div[data-testid="tweet"]         <- nested tweet = quote tweet
```

## 3. Reddit DOM Structure

### Key Finding

**Reddit's redesign (new.reddit.com) uses a component-based feed with stable `data-testid` attributes similar to Twitter. Old Reddit (old.reddit.com) uses semantic HTML with class names that are stable but minimal. Supporting both requires two adapter variants.**

### New Reddit Feed Structure

```
div[data-testid="post-container"]        <- outer post wrapper
  div[data-testid="post"]                <- post content
    a[data-testid="post-title"]          <- post title (+ href with post ID)
    div[data-testid="post-author"]       <- author info
    time                                 <- post timestamp
    div[data-testid="vote-arrows"]       <- upvote/downvote
    div[data-testid="comments-count"]    <- comment count
    div[data-testid="subreddit-name"]    <- subreddit
```

Post ID is extractable from the post URL: `/r/{subreddit}/comments/{post_id}/{slug}/`

### Old Reddit

Old Reddit uses simpler HTML with stable class names:

```
div.thing[data-fullname="t3_{post_id}"]   <- outer wrapper with post ID in data-fullname
  p.title > a.title                        <- post title
  p.tagline > a.author                    <- author (text = username)
  time.live-timestamp[datetime]            <- timestamp
  div.score.likes                          <- score
  a.comments                              <- comment count + link
```

### Reddit API vs. DOM Collection

Reddit's API (with authentication) provides structured JSON responses. The API is now rate-limited to 60 requests/minute with OAuth (free tier). For Dissipate's use case (reading what the user already sees), DOM-based collection is more reliable and avoids API quota management. The API returns fields unavailable in the DOM (account age, karma), but these are secondary signals.

## 4. Facebook / Instagram DOM Structure

### Key Finding

**Meta's platforms use extreme DOM obfuscation with server-generated class names that change frequently. Stable extraction requires targeting ARIA roles, meta tags, and data attributes. Due to the lack of stable selectors, Facebook and Instagram adapters will have higher maintenance overhead than other platforms.**

### Facebook Feed

Facebook's React-based feed uses obfuscated class names. Relatively stable anchors:

```
div[role="article"]                    <- individual post
  div[aria-label="Like"]               <- like button (accessible label stable)
  div[aria-label="Comment"]            <- comment button
  a[role="link"][href*="/user/"]       <- author profile link (UID in href)
  abbr[data-utime]                     <- timestamp (Unix epoch in data-utime)
  div[data-testid="post_message"]      <- post text (available on some variants)
```

The numeric user ID is embedded in profile links: `https://www.facebook.com/profile.php?id=<uid>` or `https://www.facebook.com/<username>`.

### Instagram Feed

Instagram's DOM is similarly obfuscated. Relatively stable anchors:

```
article[role="presentation"]           <- post container
  a[href*="/p/"]                       <- post link (shortcode = post ID)
  time[datetime]                       <- timestamp
  section[aria-label*="likes"]         <- like section
  a[href*="/"]                         <- author link
```

Instagram post IDs are encoded in the shortcode (the `/p/<shortcode>/` URL segment). Author IDs are usernames only; numeric IDs are not exposed in the DOM.

**Implementation note**: Due to Meta's aggressive anti-scraping measures (DOM changes, user-agent detection), Facebook and Instagram adapters should be treated as beta quality initially. Validation reporting from collectors will be critical to detect breakage early.

## 5. Bluesky (AT Protocol)

### Key Finding

**Bluesky's AT Protocol is the most technically favorable platform for Dissipate: the feed is rendered from a public API with stable JSON schemas, and the bsky.app web client uses clearly structured data attributes. The decentralized identifier (DID) system provides stable, platform-agnostic account IDs.**

### AT Protocol Feed API

Bluesky exposes a public AppView API that the web client uses. The web client (`bsky.app`) fetches feed data via:

```
GET https://public.api.bsky.app/xrpc/app.bsky.feed.getTimeline
Authorization: Bearer <user_token>
```

Response is structured JSON with stable schemas defined in the AT Protocol Lexicon. For DOM-based collection (what the extension sees):

```
div[data-testid="feedItem-by-{handle}"]  <- per-post container
  a[data-testid="postLink"]              <- post link (AT URI embedded)
  div[data-testid="postText"]            <- post text
```

AT URIs have the form `at://{did}/{collection}/{rkey}` — the DID is a stable, globally unique identifier. The Dissipate adapter should use the full AT URI as the `platform_post_id` and the DID as the `platform_author_id`.

### Why Bluesky Is Favorable

1. **Open API**: No ToS prohibition on reading public feeds
2. **Stable IDs**: DIDs are stable and platform-provided in the DOM
3. **Open AT Protocol**: Enables potential future integration with PDS (Personal Data Server) APIs
4. **Active CIB research**: Bluesky has documented early-stage coordinated campaigns, making it high-value for detection

## 6. TikTok DOM Structure

### Key Finding

**TikTok's web client is a next.js application. Feed items are rendered with data attributes, but the author's numeric user ID is not reliably present in the DOM — it requires interception of network responses. TikTok's mobile-first design means the web client has less structured feed metadata than other platforms.**

### Feed Structure (TikTok Web)

```
div[data-e2e="recommend-list-item-container"]  <- outer post wrapper
  a[href*="/@{username}/video/{video_id}"]      <- post link (video ID in href)
  strong[data-e2e="video-author-uniqueid"]      <- author handle (@username)
  p[data-e2e="video-desc"]                     <- video description
  strong[data-e2e="like-count"]                <- like count
  strong[data-e2e="comment-count"]             <- comment count
  strong[data-e2e="share-count"]               <- share count
```

Video ID is extractable from the URL: `/@{username}/video/{video_id}`.

Author numeric ID is embedded in `__UNIVERSAL_DATA_FOR_REHYDRATION__` script tag on the post detail page, but NOT reliably in the feed DOM. Use HMAC of the lowercase `@handle` as the pseudonymized author ID.

## 7. Mastodon and the Fediverse

### Key Finding

**Mastodon instances serve ActivityPub-formatted data via a public API. The web client uses status IDs and account IDs that are stable and directly accessible in the DOM. The federated nature means each instance has a different base URL but the same DOM structure.**

### Mastodon Feed

Mastodon's Glitch-social and vanilla clients share a common React-based feed:

```
article.status                         <- post container
  div.status__wrapper[data-id]         <- status ID in data-id attribute
  a.status__display-name[href*="/@"]   <- author link (acct in href)
  time[datetime]                       <- timestamp
  div.status__content                  <- post content
  div.status__action-bar
    button[title="Favourite"]          <- like button (title stable)
    button[title="Boost"]              <- boost (repost) button
    button[title="Reply"]              <- reply button
```

Status ID is directly available in `data-id`. Author ID is in the `href` as `{instance}/@{username}` — the fully qualified `user@instance.social` acct is the stable identifier.

## 8. Adapter Maintenance Strategy

### Selector Stability Hierarchy (Most to Least Stable)

1. `data-testid` attributes — set by engineering for testing; stable across builds
2. `aria-label`, `role` attributes — set for accessibility; stable across visual redesigns
3. `data-*` custom attributes — platform-specific data hooks; moderately stable
4. Element IDs — occasionally stable; often reused
5. Class names — least stable; change on every build when using CSS Modules or atomic CSS

### Automated Breakage Detection

Each adapter exposes a `validateSelectors()` method that the extension calls on every page load. The result is reported to the server on the next sync cycle. Server-side dashboard shows per-platform selector health across all active collectors. Breakage is defined as >10% of collectors on that platform reporting zero posts extracted in the last 24 hours.

### Headless Browser Test Harness

A CI job runs Playwright against archived HTML snapshots of each platform's feed to validate that selectors still extract the expected fields. When platform DOM changes break the snapshots, the CI job fails, triggering a manual selector review. Updated selectors are deployed via the server-pushed `SelectorConfig` JSON without requiring an extension update.

## Sources

- [hiQ Labs v. LinkedIn (9th Cir. 2022)](https://cdn.ca9.uscourts.gov/datastore/opinions/2022/04/18/17-16783.pdf)
- [Van Buren v. United States (Supreme Court, 2021)](https://www.supremecourt.gov/opinions/20pdf/19-783_k53l.pdf)
- [Twitter API v2 Docs](https://docs.x.com/x-api)
- [Reddit API Documentation](https://www.reddit.com/dev/api/)
- [Bluesky AT Protocol Lexicon](https://atproto.com/lexicon)
- [Bluesky AppView API](https://docs.bsky.app/docs/api/app-bsky-feed-get-timeline)
- [Mastodon Status Entity](https://docs.joinmastodon.org/entities/Status/)
- [TikTok Developer Portal](https://developers.tiktok.com/)
- [Meta Platform ToS](https://www.facebook.com/legal/terms)
- [Twitter ToS §4](https://twitter.com/en/tos)
- [Himelein-Wachowiak et al. — Bots and Misinformation Spread on Social Media (JMIR, 2021)](https://www.jmir.org/2021/5/e26933)
- [ARIA in HTML (W3C)](https://www.w3.org/TR/html-aria/)
- [Playwright Selectors](https://playwright.dev/docs/selectors)
