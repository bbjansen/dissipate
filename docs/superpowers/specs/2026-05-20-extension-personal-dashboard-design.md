# Extension Personal Dashboard — Design Spec

**Sub-project:** 1b (Extension Personal Dashboard)
**Date:** 2026-05-20
**Status:** Draft
**Depends on:** 1a (X SSO Auth + Guest Access) — completed

---

## Context

Dissipate's Phase 1 collector strategy has three conversion steps:

1. Browse the public dashboard (guest) → connect with X
2. See the personal threat page → install the extension
3. Use Tier 1 local analysis → upgrade to Tier 2/3 to earn tokens

This spec covers step 2: the `/personal` route on the public dashboard that bridges the extension's local analysis with the collective dashboard.

## Architecture: Option C — Dashboard Route with Extension Message Passing

The personal dashboard is NOT a separate UI inside the extension. It's a route on the main dashboard (`/personal`) that:

- Detects whether the extension is installed via `window.postMessage`
- Receives local analysis data from the extension
- Renders personal threat panels using that data
- Shows the collective dashboard around it for comparison

This ensures every personal dashboard view happens on the Dissipate domain, maximizing conversion opportunities.

## The Conversion Funnel (One Page, Three States)

### State 1: No Extension Installed

The `/personal` page shows an install prompt:

- Explanation of the privacy-first extension
- Privacy tier breakdown (Tier 1: local-only, Tier 2: server sync, Tier 3: anonymous contribution)
- Visual diagram of what stays on-device vs what's shared
- "Install Extension" button (links to Chrome Web Store / Firefox Add-ons)
- Animated preview of what the personal dashboard looks like with data

### State 2: Extension Installed, Not Connected with X

- Extension sends local analysis data to the page via `window.postMessage`
- Dashboard renders personal threat panels with real data from the user's browsing
- Panels show: personal feed health score, bots in timeline, suspicious accounts interacted with, narrative exposure
- Nudge: "Connect with X to compare your data with collective intelligence from N collectors"
- All data is local — no server communication

### State 3: Extension Installed + X Connected (Tier 1)

- Same as State 2, plus:
- User profile visible in sidebar
- "Upgrade to Tier 2" prompt explaining token rewards
- Side-by-side comparison panels: "Your timeline" vs "Collective detection"

### State 4: Tier 2/3 (Server Sync)

- Personal data enriched with server-side analysis
- "That account you interacted with is part of Campaign X"
- Coordination network overlaps between personal and collective
- Token balance and collector status visible
- Full merged experience

## Extension ↔ Dashboard Communication

### Detection Protocol

```
Dashboard loads /personal
    → Posts: { type: 'dissipate:ping', version: '1.0' }
    → Listens for: { type: 'dissipate:pong', version: '1.0', capabilities: [...] }
    → If no pong within 2s: show install prompt (State 1)
    → If pong received: request data
```

### Data Exchange Protocol

```
Dashboard → Extension: { type: 'dissipate:request-data', scope: 'personal-dashboard' }
Extension → Dashboard: { type: 'dissipate:personal-data', payload: PersonalAnalysis }
```

### PersonalAnalysis Payload

```typescript
interface PersonalAnalysis {
  feedHealthScore: number; // 0-100
  botsDetected: number; // count in timeline
  suspiciousInteractions: number; // accounts interacted with flagged as suspicious
  narrativeExposure: {
    // narratives detected in feed
    category: string;
    count: number;
    trend: 'rising' | 'stable' | 'falling';
  }[];
  timelineAccounts: {
    // accounts in their feed with scores
    pseudonym: string; // HMAC pseudonym (privacy-preserving)
    automationScore: number;
    coordinationScore: number;
    interactionCount: number;
  }[];
  analysisTimestamp: string; // ISO timestamp of last analysis
  observationCount: number; // total observations collected locally
  extensionVersion: string;
  tier: 1 | 2 | 3;
  collectorId?: string; // only present if Tier 2/3
}
```

### Security

- Messages are origin-checked (extension only accepts messages from dissipate.io / localhost:3002)
- No raw content is sent — only aggregated scores and pseudonymized IDs
- Extension never sends data it wouldn't send at the user's current tier
- Dashboard validates message schema before rendering

## Personal Dashboard Panels

| Panel ID                 | Title                   | Description                                                    | Tier |
| ------------------------ | ----------------------- | -------------------------------------------------------------- | ---- |
| `personal-health`        | Feed Health Score       | Overall health gauge (0-100) with trend                        | 1    |
| `personal-bots`          | Bots in Your Timeline   | Count + list of suspicious accounts you follow/interact with   | 1    |
| `personal-narratives`    | Narrative Exposure      | What narratives are being pushed in your feed                  | 1    |
| `personal-interactions`  | Suspicious Interactions | Accounts you've interacted with that have high scores          | 1    |
| `personal-timeline`      | Your Activity           | Timeline of observations from your browsing                    | 1    |
| `personal-vs-collective` | Your Feed vs Collective | Side-by-side comparison of personal vs global detection        | 2+   |
| `personal-campaigns`     | Campaigns in Your Feed  | Detected campaigns that overlap with accounts in your timeline | 2+   |
| `personal-enriched`      | Server Insights         | Server-enriched analysis results for your contributed data     | 2+   |

## Sidebar Integration

Add `/personal` to the sidebar nav between Network and Alerts:

```
Overview
Campaigns
Accounts
Entities
Network
Personal          ← NEW (always visible, different states based on extension/auth)
Alerts            🔒
Live Feed         🔒
...
```

The `/personal` nav item should:

- Always be visible (not gated) — it's the extension install funnel
- Show a special icon (shield or fingerprint)
- Show a badge when extension is active: "LIVE" indicator
- No lock icon — this page is accessible to everyone

## Privacy Tier Explanation Component

A reusable component shown on the install prompt (State 1) and in the extension settings:

```
┌─────────────────────────────────────────────┐
│ Your Data, Your Rules                        │
├─────────────────────────────────────────────┤
│                                              │
│ 🟢 Tier 1: Local Only (Default)             │
│    Everything stays on your device.          │
│    No account required. No data leaves.      │
│                                              │
│ 🔵 Tier 2: Server Sync                      │
│    Pseudonymized data syncs to help detect   │
│    coordinated campaigns. Earn tokens.       │
│    Requires X connect.                       │
│                                              │
│ 🟣 Tier 3: Anonymous Contribution           │
│    Aggregated signals using cryptographic    │
│    thresholding. Maximum privacy + maximum   │
│    collective benefit.                       │
│                                              │
└─────────────────────────────────────────────┘
```

## Extension Changes (Minimal)

The extension needs minimal changes for 1b:

1. Listen for `dissipate:ping` messages from the dashboard origin
2. Respond with `dissipate:pong` including capabilities
3. On `dissipate:request-data`, compile `PersonalAnalysis` from local wa-sqlite and respond
4. Popup button: "Open Dashboard" → navigates to `dissipate.io/personal`

The extension does NOT need its own dashboard UI. The popup remains minimal (status, tier, "Open Dashboard" button).

## Out of Scope

- Extension ↔ Dashboard identity bridge (sub-project 1c)
- Collector key auto-provisioning (sub-project 1c)
- Token earning mechanics (separate spec)
- Tier upgrade flows within the extension (separate spec)
- Chrome Web Store / Firefox Add-ons publishing
