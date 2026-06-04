# ADR-034: Push Notification Architecture

**Date**: 2026-05-19
**Status**: Accepted
**Deciders**: Dissipate Core Team
**Category**: Technical

## Context

Dissipate has two client surfaces that require push notifications: the Next.js dashboard (web application) and the Chrome extension. Each surface has different technical capabilities and delivery constraints.

The dashboard runs in a standard browser tab. The Web Push API (RFC 8030) with VAPID authentication (RFC 8292) is the standard mechanism for delivering push notifications to web applications, even when the tab is not active. Web Push requires a service worker registration and a VAPID key pair.

The Chrome extension runs as a browser extension with access to `chrome.notifications`, which creates native OS notifications without requiring Web Push infrastructure. The extension already maintains a WebSocket connection to the Dissipate gateway for real-time score sync; push notifications can be delivered over this existing channel.

Two server-side systems generate notifications: the Shield worker (personalized alerts about bot followers, campaign exposure, suspicious interactions with the user's accounts) and the Radar worker (scan complete events, watchlist matches, network threat detections). Both workers must deliver notifications through the same pipeline to avoid duplicating delivery logic.

## Decision

### Dashboard: VAPID Web Push

The dashboard uses the Web Push API with VAPID authentication. The dashboard's `push-subscription.ts` module handles subscription registration using the VAPID public key. Subscriptions are stored server-side and associated with the user's account. The push notification delivery worker (`services/push-notification/`) consumes messages from `q.push.deliver` and sends Web Push notifications via the `pywebpush` library using the VAPID private key.

### Extension: chrome.notifications via WebSocket

The extension receives notification payloads over its existing WebSocket connection to the gateway. The `shield-ws.ts` module listens for push events on the WebSocket channel and creates native notifications via `chrome.notifications.create`. Notification click handlers (`chrome.notifications.onClicked`) deep-link to the relevant dashboard page or extension popup view.

### Publish Paths

Both Shield and Radar workers publish personalized push messages to the `push.deliver` topic exchange, which routes to `q.push.deliver`. The push notification delivery worker consumes from this queue and dispatches to the appropriate channel based on the user's registered subscription type (Web Push subscription for dashboard, WebSocket for extension).

```
Shield Worker  ──┐
                  ├──→ push.deliver (exchange) ──→ q.push.deliver ──→ Push Delivery Worker
Radar Worker   ──┘
```

Shield publishes notifications for: bot follower detected, campaign exposure alert, suspicious interaction warning, filter rule match on flagged account.

Radar publishes notifications for: network scan complete, watchlist match found, network threat detected, narrative spike in watched topic.

### Delivery Matrix

| Severity | Dashboard                | Extension                   | Example                                  |
| -------- | ------------------------ | --------------------------- | ---------------------------------------- |
| Critical | Web Push + in-app banner | chrome.notification + badge | Active campaign targeting user's network |
| High     | Web Push                 | chrome.notification         | Bot follower detected, watchlist match   |
| Medium   | In-app only (no push)    | Badge count only            | Scan complete, new scores available      |
| Low      | In-app feed only         | Silent                      | Weekly summary, leaderboard update       |

### Deduplication

Both Shield and Radar workers deduplicate notifications via Redis with a 30-minute window keyed on `user_id:notification_type:entity_id`. This prevents duplicate notifications when the same event is processed by multiple worker instances or when overlapping alerts reference the same entity.

## Consequences

### Positive

- Dashboard and extension use platform-native notification mechanisms (Web Push and chrome.notifications respectively), providing the best user experience on each surface.
- The shared `push.deliver` exchange means Shield and Radar do not need to know about delivery channels — they publish a notification intent, and the delivery worker handles routing.
- Redis-based deduplication with a 30-minute window prevents notification spam from duplicate events without requiring coordination between Shield and Radar workers.

### Negative

- Two distinct delivery mechanisms (Web Push and WebSocket) require the push delivery worker to maintain logic for both channels. Adding a third client surface (e.g., mobile app) would require a third delivery path.
- Web Push delivery is best-effort — push services (FCM, Mozilla push service) do not guarantee delivery. Critical notifications may need an in-app fallback to ensure they are seen.
- The WebSocket channel for extension notifications depends on the extension maintaining an active connection. If the service worker is terminated and the WebSocket drops, notifications are delayed until the next alarm-triggered reconnection.

### Neutral

- VAPID key management is a deployment concern. The private key must be available to the push delivery worker; the public key must be embedded in the dashboard build. Key rotation requires re-subscribing all existing push subscriptions.
- The delivery matrix severity levels are configurable per user via notification preferences stored in `chrome.storage.local` (extension) and user settings (dashboard).
