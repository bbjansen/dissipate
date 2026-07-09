# Platform Adapters — Status

How the extension collects observations from each social platform, which
platforms are live today, and what it takes to add another. This is the
current-state companion to the design note in
[`research/014-platform-adapter-design.md`](research/014-platform-adapter-design.md).

## Two collection mechanisms

The extension supports two pluggable registries, chosen per platform by how the
platform exposes its feed:

| Mechanism           | Registry                                         | Contract                                                                                                              | When to use                                                                                                                                                                                                                                                            |
| ------------------- | ------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **API interceptor** | `extension/src/platform/interceptor.registry.ts` | `interceptor.contract.ts` — `matchesUrl(url)` + `parse(body, sessionId)`                                              | Platform loads its feed over a JSON API the page fetches. The MAIN-world content script wraps `fetch`/`XHR`, and the first interceptor whose `matchesUrl` accepts the response URL parses it into `RawObservation[]`. Preferred — structured, stable, no DOM coupling. |
| **DOM adapter**     | `extension/src/platform/platform.registry.ts`    | `platform.contract.ts` — `getFeedObserverConfig()`, `extractObservation(el)`, `getSelectors()`, `validateSelectors()` | Platform renders server-side HTML (or the API is impractical). A `MutationObserver` watches the feed container and `extractObservation` reads each post element. Selector-driven so config can be pushed without a release.                                            |

Both emit the same `RawObservation` shape, so everything downstream (dedup,
enrichment, persistence) is platform-agnostic.

## Live platforms

| Platform    | Enum        | Mechanism                           | Hosts (manifest)                                                                          | Registered at                         |
| ----------- | ----------- | ----------------------------------- | ----------------------------------------------------------------------------------------- | ------------------------------------- |
| X / Twitter | `x_twitter` | API interceptor **+** DOM adapter   | `x.com`, `twitter.com`                                                                    | `x-interceptor.ts:17`, `x-feed.ts:31` |
| Bluesky     | `bluesky`   | API interceptor (AT Protocol XRPC)  | `bsky.app`                                                                                | `x-interceptor.ts:18`                 |
| Mastodon    | `mastodon`  | API interceptor (REST v1 timelines) | `mastodon.social`, `hachyderm.io`, `infosec.exchange`, `mastodon.online`, `fosstodon.org` | `x-interceptor.ts:19`                 |
| Reddit      | `reddit`    | DOM adapter                         | `old.reddit.com` only                                                                     | `x-feed.ts:34`                        |

Notes:

- **X** is covered both ways: the interceptor parses the GraphQL/REST timeline
  responses; the DOM adapter (`twitter.adapter.ts`, `article[data-testid="tweet"]`)
  is the fallback for timeline items not seen on the wire.
- **Mastodon** matching is instance-agnostic by URL path (`/api/v1/timelines/...`),
  but the manifest still has to enumerate each instance host it may run on — add
  new instances to both `content_scripts.matches` and `web_accessible_resources`
  in `extension/manifest.json`.
- **Reddit** is `old.reddit.com` only. Modern `reddit.com` renders through React
  with server-generated markup and no stable post attributes, so it needs the
  interceptor path (or React-fiber introspection) — deferred.

Registration for all of the above happens once, at content-script load, in
`extension/src/entry/content-scripts/` (`x-interceptor.ts` for interceptors,
`x-feed.ts` for DOM adapters).

## Adding a platform

**API interceptor (preferred):**

1. Add the platform id to `PlatformType` in
   `extension/src/shared/types/platform.types.ts`.
2. Implement `PlatformInterceptor` (`matchesUrl` + `parse`) under
   `extension/src/platform/<name>/`.
3. `interceptorRegistry.register(new <Name>Interceptor())` in `x-interceptor.ts`
   (order = match priority; first match wins).
4. Add the host(s) to `content_scripts.matches` and `web_accessible_resources`
   in `extension/manifest.json`.

**DOM adapter:**

1. Add the platform id to `PlatformType`.
2. Implement `PlatformAdapter` under `extension/src/platform/<name>/` with a
   selector config.
3. `platformRegistry.register(new <Name>Adapter(), ['<hostname>'])` in
   `x-feed.ts`.
4. Add the host to the manifest as above.

## Deferred / hard platforms

Declared in the enum for schema completeness but **not implemented**, with the
blocker for each:

| Platform  | Enum            | Blocker                                                                                                                                                                        |
| --------- | --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Facebook  | `facebook`      | ToS explicitly prohibits automated collection (high enforcement risk); server-generated, frequently-rotating DOM class names — no stable selectors. Needs a logged-in session. |
| Instagram | `instagram`     | Same Meta ToS risk; DOM obfuscated; numeric author ids not exposed in the DOM (only usernames / shortcodes). Needs a logged-in session.                                        |
| TikTok    | `tiktok`        | ToS prohibits scraping (developer ToS/API required); Next.js client where the author user id is not reliably in the DOM — requires network interception.                       |
| YouTube   | `youtube`       | ToS requires the Data API for automated collection; lazy-loaded feed + comment carousels complicate DOM extraction.                                                            |
| Telegram  | `telegram`      | Web client exposes only public channel listings; MTProto API is rate-limited. Would ship as an optional host permission to reduce install friction.                            |
| Threads   | — (not in enum) | Meta platform; inherits Instagram's ToS + DOM-obfuscation blockers. Out of scope.                                                                                              |

The hard platforms share a theme: they need an authenticated, logged-in session
and/or defeat active anti-automation measures, which is why they are deferred
rather than adapter-shaped work. The `research/014-platform-adapter-design.md`
note carries the exploratory selector research for Facebook/Instagram/TikTok if
that changes.
