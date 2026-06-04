# Analyst Dashboard — Global View Frontend Component Spec

**Date**: 2026-05-17
**Version**: 1.0
**Status**: Draft
**Component**: `analyst-dashboard`
**Tier requirement**: Analyst ($199/month) or Enterprise

---

## Table of Contents

1. [Purpose & Responsibilities](#1-purpose--responsibilities)
2. [Tech Stack](#2-tech-stack)
3. [Component Architecture](#3-component-architecture)
4. [Campaign Review Workflow (GDPR Art. 22 Compliance)](#4-campaign-review-workflow-gdpr-art-22-compliance)
5. [Evidence Permalink Generation](#5-evidence-permalink-generation)
6. [Guardian Governance UI](#6-guardian-governance-ui)
7. [Live Score Updates](#7-live-score-updates)
8. [API Integration](#8-api-integration)
9. [Data Subject Rights (GDPR Art. 22)](#9-data-subject-rights-gdpr-art-22)
10. [Error States](#10-error-states)
11. [Testing Approach](#11-testing-approach)
12. [Dependencies](#12-dependencies)

---

## 1. Purpose & Responsibilities

### What This Component Does

The Analyst Dashboard is the primary human-in-the-loop interface for the Dissipate Global View. It serves threat intelligence analysts, investigative journalists, and NGO researchers with Analyst or Enterprise tier subscriptions. Its core job is to surface analyst-actionable campaign intelligence, support the GDPR Art. 22 human review requirement, and provide the Guardian governance workflow for campaign state transitions.

Specifically, the dashboard is responsible for:

- Displaying the live campaign list with sortable, filterable rows and 14-day activity sparklines
- Providing the Campaign Detail View: four-panel layout with summary, timeline, coordination network graph, and evidence feed
- Implementing the analyst review workflow: confirm, dispute, retract, and defer actions with full audit trail support
- Rendering the Guardian governance panel: quorum counter, recusal notices, cross-partisan diversity score, and escalation indicators
- Generating evidence permalinks for confirmed campaigns (`https://dissipate.io/c/{campaign_id}`)
- Displaying trust score health for contributors and top collectors
- Providing the HyDE natural-language search bar for campaign exploration
- Receiving live score pushback and campaign alerts via Socket.IO without full page reload
- Surfacing GDPR DSAR-flagged accounts with score suppression indicators
- Providing export flows (PDF, STIX, CSV, JSON, GraphML, SVG/PNG) initiated from campaign detail

### What This Component Does NOT Do

This component contains no data collection logic. It does not:

- Collect, ingest, or process raw social media observations
- Contain browser extension logic of any kind
- Display raw post content (text, images, video) from observed social media accounts
- Expose individual pseudonymized account identifiers to the UI (account counts are integers only except in the internal analyst network graph, where pseudonyms are scoped to the active session and never persisted client-side)
- Make direct decisions about account status — all scoring and flagging logic is server-side
- Store analyst PII or session data beyond the JWT issued at login
- Implement its own authentication system — JWT is received from and validated by the API & Auth component

---

## 2. Tech Stack

### Core Framework

| Concern    | Choice          | Rationale                                                          |
| ---------- | --------------- | ------------------------------------------------------------------ |
| Language   | TypeScript 5.4+ | Required for NestJS API alignment; shared DTO types                |
| Framework  | React 18+       | Component ecosystem; concurrent features for live update rendering |
| Build tool | Vite 5+         | Fast HMR; native ESM                                               |
| CSS        | Tailwind CSS 3+ | Utility-first; no runtime cost; consistent design tokens           |

### State Management

| State domain                                                                             | Library                        | Rationale                                                                                                        |
| ---------------------------------------------------------------------------------------- | ------------------------------ | ---------------------------------------------------------------------------------------------------------------- |
| Server state (campaigns, scores, collectors)                                             | React Query (TanStack Query 5) | Automatic caching, background refetch, stale-while-revalidate; eliminates manual loading/error state boilerplate |
| UI state (selected campaign, filter panel open, modal visibility, active vote selection) | Zustand 4                      | Minimal boilerplate; no provider wrapping; devtools support                                                      |
| Form state (review notes, confidence annotation, dispute reason)                         | React Hook Form 7              | Uncontrolled components; built-in validation; minimal re-renders                                                 |

React Query handles all server-derived data. Zustand holds ephemeral UI state that does not need server persistence. These two domains are kept strictly separate — no server state is copied into Zustand.

### Visualization

| Use case                       | Library                                     | Rationale                                                                                        |
| ------------------------------ | ------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| Coordination network graph     | Graphology + Sigma.js v2                    | WebGL rendering; handles 50–10,000 node graphs; MIT license; matches research 018 recommendation |
| Campaign activity timeline     | Recharts 2                                  | React-native chart components; composable API; responsive containers                             |
| Bot score sparklines (14-day)  | Recharts (SparklineChart)                   | Consistency with timeline; lightweight                                                           |
| Large campaigns (>1,000 nodes) | Server-rendered SVG/PNG from NetworkX/Gephi | Client cannot render at this scale; served as static image with download link                    |

### Real-Time

Socket.IO client 4 — connects to the NestJS WebSocket Gateway. The client subscribes to the authenticated user's room after JWT handshake. Incoming events update React Query's cache directly, avoiding any duplicate state.

### Authentication

JWT issued by the API & Auth component at login. Stored in `httpOnly` cookie (not localStorage). Every API call includes the cookie automatically. The WebSocket handshake passes the JWT in the `auth` object (`{ token: jwt }`). The dashboard does not implement login; it redirects to the auth service if the JWT is absent or expired.

### Accessibility

WCAG 2.1 AA target. `axe-core` in CI. All interactive elements keyboard navigable. Graph views include a tabular data fallback (`role="table"`) for screen reader users. Color-coding always supplemented with shape/label encoding.

---

## 3. Component Architecture

All components are capped at 200 lines. Logic that would exceed this limit is extracted into a hook (suffix `.hook.ts`) or utility (suffix `.util.ts`). No private functions inside components — extract to named hooks or utilities in co-located files.

### Directory Structure

```
src/
  features/
    campaigns/
      CampaignListView.tsx
      CampaignListView.hook.ts
      CampaignListRow.tsx
      CampaignListFilters.tsx
      CampaignDetailView.tsx
      CampaignDetailView.hook.ts
      CampaignSummaryPanel.tsx
      CampaignTimelinePanel.tsx
      CampaignEvidenceFeed.tsx
      CampaignEvidenceFeed.hook.ts
      campaign.types.ts
    network/
      CoordinationNetworkGraph.tsx
      CoordinationNetworkGraph.hook.ts
      network.constants.ts
      network.util.ts
    review/
      AnalystReviewPanel.tsx
      AnalystReviewPanel.hook.ts
      ReviewActionButtons.tsx
      DisputeReasonForm.tsx
      RetractConfirmModal.tsx
    guardian/
      GuardianWorkflowPanel.tsx
      GuardianWorkflowPanel.hook.ts
      QuorumCounter.tsx
      RecusalNotice.tsx
      DiversityScoreBadge.tsx
      EscalationBanner.tsx
    trust/
      TrustScoreDashboard.tsx
      TrustScoreDashboard.hook.ts
      CollectorHealthCard.tsx
      AnomalyFlagList.tsx
    search/
      HyDESearchBar.tsx
      HyDESearchBar.hook.ts
      HyDEResultCard.tsx
    permalink/
      PermalinkButton.tsx
      PermalinkModal.tsx
      PermalinkTombstone.tsx
  shared/
    components/
      Toast.tsx
      ToastContainer.tsx
      LoadingSkeleton.tsx
      ErrorBoundary.tsx
      StatusBadge.tsx
      ConfidenceBar.tsx
      PlatformIcon.tsx
      DSARFlag.tsx
    hooks/
      useSocket.hook.ts
      useAuth.hook.ts
      useCampaignState.hook.ts
    api/
      campaigns.api.ts
      trust.api.ts
      collectors.api.ts
      api.client.ts
    types/
      api.types.ts
      socket.types.ts
  store/
    ui.store.ts
  App.tsx
  main.tsx
```

### Feature Area: CampaignListView

**Responsibility**: Filterable, sortable list of all campaigns visible to the authenticated analyst.

```
CampaignListView                       (campaigns/CampaignListView.tsx)
  useCampaignList                      (campaigns/CampaignListView.hook.ts)
    — React Query: GET /campaigns
    — Zustand: selectedFilters, sortColumn, sortDirection
  CampaignListFilters                  (campaigns/CampaignListFilters.tsx)
    — Filter controls: status, platform, confidence range, date range
    — Writes to Zustand ui.store selectedFilters
  CampaignListRow[]                    (campaigns/CampaignListRow.tsx)
    — One row per campaign
    — Displays: name, confidence bar, platform icons, account count, sparkline, status badge
    — Sparkline: 14-day observation count via Recharts SparklineChart
    — onClick -> navigate to /campaigns/:id
```

Default sort: confidence descending. Analysts override via column header click. Filter state persists in Zustand for the session.

**useCampaignList hook responsibilities**:

- Subscribe to React Query `['campaigns', filters]` query
- Apply client-side sort (column + direction) to the returned list
- Expose `isLoading`, `isError`, `campaigns`, `filters`, `setFilters`, `sortConfig`, `setSortConfig`
- Subscribes to the user's personal room `analyst:{analyst_id}` (not a global channel) to receive new campaign notifications; on incoming `campaign_alert` event in that room: invalidate `['campaigns']` query and show toast

### Feature Area: CampaignDetailView

**Responsibility**: Full investigation view for a single campaign. Four-panel layout.

```
CampaignDetailView                     (campaigns/CampaignDetailView.tsx)
  useCampaignDetail                    (campaigns/CampaignDetailView.hook.ts)
    — React Query: GET /campaigns/:id
  CampaignSummaryPanel                 (campaigns/CampaignSummaryPanel.tsx)
    — Name, status badge, confidence breakdown (structural / temporal / content / behavioral)
    — Temporal extent: first_observed, last_observed, peak_activity, duration
    — Platforms, account_count, observation_count
    — Primary narratives, hashtags, target entities
    — PermalinkButton (if status = confirmed)
  CampaignTimelinePanel                (campaigns/CampaignTimelinePanel.tsx)
    — Recharts ComposedChart: observation count per hour/day + coordination score overlay
    — Highlight: peak, first_seen, last_seen as reference lines
    — Click on time point -> dispatches timeWindowFilter to Zustand -> other panels filter
  CoordinationNetworkGraph             (network/CoordinationNetworkGraph.tsx)
    — Graphology + Sigma.js v2 graph
    — Node size = coordination_score; color = Leiden community; saturation = automation_score
    — Edge color by type (co_timing=red, co_posts_text=orange, co_posts_url=yellow,
        co_posts_hashtag=light-yellow, co_posts_media=purple, co_replies_target=blue,
        semantic_similarity=gray, cross_platform=bright-green)
    — Zoom, pan, lasso select; click node -> Account detail panel
    — Edge bundling when edge count > 2,000
    — Fallback: server-rendered SVG/PNG for campaigns with >1,000 nodes
  CampaignEvidenceFeed                 (campaigns/CampaignEvidenceFeed.tsx)
    — MMR-deduped observation sample: pseudonymized author, platform icon, timestamp,
        text excerpt (truncated, no raw content display), coordination signal tags
    — "Flag as false positive" per observation -> POST /observations/:id/flag
    — Export selection: CSV, STIX buttons
  AnalystReviewPanel                   (review/AnalystReviewPanel.tsx)
  GuardianWorkflowPanel                (guardian/GuardianWorkflowPanel.tsx)
```

**useCampaignDetail hook responsibilities**:

- React Query `['campaign', id]` with `staleTime: 30_000`
- Subscribes to the per-campaign room `campaign:{id}` on mount; unsubscribes on unmount. This is a distinct room from the user's personal `analyst:{analyst_id}` room used by CampaignListView.
- On incoming `score_update` or `campaign_alert` event in the `campaign:{id}` room matching `entity_id = id`: update React Query cache via `queryClient.setQueryData`
- Expose `campaign`, `isLoading`, `isError`, `timeWindowFilter`, `setTimeWindowFilter`

### Feature Area: CoordinationNetworkGraph

**Responsibility**: D3-style force-directed graph of account coordination clusters, rendered via Graphology + Sigma.js v2.

```
CoordinationNetworkGraph               (network/CoordinationNetworkGraph.tsx)
  useCoordinationGraph                 (network/CoordinationNetworkGraph.hook.ts)
    — Accepts: GraphDto (nodes[], edges[])
    — Builds Graphology MultiGraph from DTO
    — Applies ForceAtlas2 layout from graphology-layout-forceatlas2
    — Returns: graphRef (Graphology instance), sigmaRef (Sigma instance)
    — Handles node click -> callback prop onNodeSelect(nodeId)
    — Handles lasso select -> callback prop onLassoSelect(nodeIds[])
    — Edge bundling: activates when edges.length > 2_000
    — Large campaign fallback: if node count > 1_000 and serverImageUrl is present,
        renders <img> with download link instead of Sigma canvas
  networkEdgeStyle                     (network/network.constants.ts)
    — EDGE_COLOR_MAP: Record<EdgeType, string>
    — EDGE_STYLE_MAP: Record<EdgeType, 'solid' | 'dashed' | 'dotted'>
  buildGraphologyGraph                 (network/network.util.ts)
    — Pure function: GraphDto -> Graphology MultiGraph
    — No side effects; unit-testable
```

The graph component is a pure renderer: it accepts `nodes`, `edges`, `serverImageUrl`, and callbacks as props. All Graphology/Sigma lifecycle logic lives in `useCoordinationGraph`. The component itself stays under 200 lines.

Accessibility: a tabular fallback listing all nodes (pseudonym, coordination_score, community_id) and edges (source, target, type, weight) is rendered alongside the canvas with `aria-hidden="true"` on the canvas and `class="sr-only"` on the table. Keyboard users navigate via the table.

### Feature Area: AnalystReviewPanel

**Responsibility**: Presents the evidence review interface and action buttons for campaign state transitions. Enforces GDPR Art. 22 human-in-the-loop requirement at the UI layer.

```
AnalystReviewPanel                     (review/AnalystReviewPanel.tsx)
  useAnalystReview                     (review/AnalystReviewPanel.hook.ts)
    — Holds: pendingAction, confidenceAnnotation, reviewNote
    — Calls: POST /campaigns/:id/confirm | dispute | retract
    — On success: invalidates ['campaign', id] and ['campaigns']
    — On Guardian quorum not met: surfaces error state (see Section 10)
  ReviewActionButtons                  (review/ReviewActionButtons.tsx)
    — "Confirm CIB" button (primary) — disabled if already confirmed
    — "Dispute" button (secondary) — always enabled for detected/confirmed
    — "Retract" button (danger) — requires confirmation modal
    — "Defer 24h" button (tertiary) — sets a watch reminder
    — Each button shows Guardian rank requirement and quorum status tooltip
  DisputeReasonForm                    (review/DisputeReasonForm.tsx)
    — React Hook Form controlled
    — Fields: dispute_reason (select from enumerated reasons), free_text_note
    — Confidence annotation slider (0.0 – 1.0)
    — Submit -> POST /campaigns/:id/dispute
  RetractConfirmModal                  (review/RetractConfirmModal.tsx)
    — Blocking modal: "This will trigger the retraction cascade and notify all
        API subscribers within 48 hours. This action cannot be undone without
        staff intervention."
    — Requires typed confirmation ("RETRACT") before enabling submit
    — Submit -> POST /campaigns/:id/retract
```

**Rank gate**: If the authenticated user's trust_score < 0.8 (not a Guardian), the action buttons are disabled and a tooltip explains: "Guardian rank (trust score ≥ 0.8) required. Your current score: {score}." The panel is still visible for non-Guardian analysts in read-only mode so they can follow the review workflow.

### Feature Area: TrustScoreDashboard

**Responsibility**: Overview of contributor health, top collectors, and anomaly flags. Intended for analyst triage of data quality issues.

```
TrustScoreDashboard                    (trust/TrustScoreDashboard.tsx)
  useTrustScores                       (trust/TrustScoreDashboard.hook.ts)
    — React Query: GET /trust-scores and GET /collectors
    — Computes: mean trust score, std deviation, flagged count
  CollectorHealthCard[]                (trust/CollectorHealthCard.tsx)
    — Per collector: pseudonym, trust_score, rank badge, acceptance_rate,
        last_contribution_at, anomaly_flags count
    — Anomaly flag icon if collector has open flags
    — Click -> Collector Detail modal (inline, not a route change)
  AnomalyFlagList                      (trust/AnomalyFlagList.tsx)
    — Sorted list of collectors with open anomaly flags
    — Flag types: sudden_volume_change, unusual_timing, cross_validation_failure
    — Action: "Investigate" link -> Campaign list filtered to that collector
```

### Feature Area: HyDESearchBar

**Responsibility**: Natural-language campaign search via Hypothetical Document Embedding. Clearly labeled as "hypothetical" per design spec 17.6. Results are suggestions, not confirmed detections.

```
HyDESearchBar                          (search/HyDESearchBar.tsx)
  useHyDESearch                        (search/HyDESearchBar.hook.ts)
    — Debounced POST /search/hyde with query string
    — Returns: HyDESearchResultDto[]
    — Maintains: isHypothetical = true flag always set
  HyDEResultCard[]                     (search/HyDEResultCard.tsx)
    — Each result: campaign summary, similarity score, "HYPOTHETICAL" badge
    — Tooltip on badge: "This result was generated by hypothetical document embedding.
        It may surface campaigns that do not exist. Verify against confirmed detections."
    — Click -> CampaignDetailView for that campaign (if real), or "No matching
        campaign found — this may be a phantom result" if entity_id is null
```

The "HYPOTHETICAL" badge is mandatory on every HyDE result and cannot be dismissed or hidden. This is a hard requirement from section 17.6 (HyDE hallucination risk).

### Feature Area: GuardianWorkflowPanel

**Responsibility**: Displays Guardian-specific governance information for the campaign under review. Shown only to users with trust_score >= 0.8 or to all analysts in read-only mode.

Fully specified in Section 6 below; component tree here for reference:

```
GuardianWorkflowPanel                  (guardian/GuardianWorkflowPanel.tsx)
  useGuardianWorkflow                  (guardian/GuardianWorkflowPanel.hook.ts)
  QuorumCounter                        (guardian/QuorumCounter.tsx)
  RecusalNotice                        (guardian/RecusalNotice.tsx)
  DiversityScoreBadge                  (guardian/DiversityScoreBadge.tsx)
  EscalationBanner                     (guardian/EscalationBanner.tsx)
```

---

## 4. Campaign Review Workflow (GDPR Art. 22 Compliance)

GDPR Art. 22 prohibits decisions based solely on automated processing that produce legally significant effects. Dissipate's compliance mechanism is that no campaign can advance from `detected` to any consequential state without a human analyst reviewing evidence and explicitly triggering a state transition. The analyst dashboard UI is the enforcement surface for this requirement.

### Campaign State Machine

```
detected
  -> under_review   (CampaignDetailView triggers POST /campaigns/:id/open on mount, which transitions the campaign to under_review server-side. The component then re-fetches campaign state.)
     -> confirmed   (analyst confirms CIB; Guardian quorum required)
     -> disputed    (analyst disputes detection; Guardian quorum required)
  -> confirmed
     -> disputed    (analyst disputes a previously confirmed campaign)
     -> retracted   (Guardian quorum required; triggers retraction cascade + webhook)
  -> disputed
     -> confirmed   (dispute resolved in favor of confirmation)
     -> retracted
  -> retracted
     -> archived    (quorum = 5; terminal state; irreversible without staff)
  -> superseded     (campaign merged or replaced; set by staff)
```

Every transition is recorded in the append-only event log server-side. The UI reflects the current state from the API response; it never manages state transitions locally.

### Step-by-Step Review Flow

**Step 1 — Analyst opens campaign**

UI action: analyst clicks a row in CampaignListView where `status = detected`.

What happens:

- Navigate to `/campaigns/:id`
- `CampaignDetailView` mounts; `useCampaignDetail` fires `GET /campaigns/:id`
- If `campaign.status === 'detected'` and analyst has not already opened it this session, the API automatically transitions to `under_review` via `POST /campaigns/:id/open` (fire-and-forget; does not block render)
- The campaign is now in `under_review`. This transition is logged server-side with the analyst's identity.

**Step 2 — Analyst reviews evidence**

The four-panel layout is displayed:

- `CampaignSummaryPanel`: confidence breakdown, narrative, platforms, account count, temporal extent
- `CampaignTimelinePanel`: 14-day activity chart with coordination score overlay
- `CoordinationNetworkGraph`: cluster visualization with edge type encoding
- `CampaignEvidenceFeed`: MMR-deduped sample observations with signal tags

`AnalystReviewPanel` and `GuardianWorkflowPanel` are visible alongside the four panels. At this stage all action buttons are active if the analyst is a Guardian.

**Step 3a — Analyst confirms**

UI action: analyst clicks "Confirm CIB" in `ReviewActionButtons`.

Pre-submit checklist displayed:

- Quorum status (required vs. current votes, from `GuardianWorkflowPanel`)
- Confidence annotation (slider, default = campaign.confidence_score)
- Optional review note (text area, max 1,000 characters)

On submit: `POST /campaigns/:id/confirm` with `{ confidence_annotation, review_note }`.

- If quorum is met and diversity threshold passes: campaign transitions to `confirmed`. Toast: "Campaign confirmed. Evidence permalink is now available."
- If quorum is not met: response is `202 Accepted`. `QuorumCounter` updates to reflect the new vote. Campaign remains `under_review`. Toast: "Vote recorded. Waiting for {remaining} more Guardian reviews."
- If panel diversity is below threshold: response is `202 Accepted` with `{ queued_for_staff_review: true }`. Toast: "Vote recorded. Panel homogeneity detected — decision forwarded to staff review."

State transition: `under_review` → `confirmed` (or stays `under_review` pending quorum)

**Step 3b — Analyst disputes**

UI action: analyst clicks "Dispute" in `ReviewActionButtons`.

`DisputeReasonForm` slides in (not a modal; inline). Analyst selects from:

- `false_positive_organic` — "This appears to be organic behavior, not coordination"
- `false_positive_satire` — "This is satirical or parody content"
- `insufficient_evidence` — "The evidence does not meet the confidence threshold"
- `data_quality` — "The underlying observations appear to be collector errors"
- `other` — free text required

Analyst adds optional evidence notes. Confidence annotation slider.

On submit: `POST /campaigns/:id/dispute` with `{ dispute_reason, review_note, confidence_annotation }`.

- Response follows same quorum and diversity logic as confirm.
- On quorum met: campaign transitions to `disputed`. Toast: "Campaign marked as disputed."

State transition: `under_review` or `confirmed` → `disputed`

**Step 3c — Analyst retracts**

UI action: analyst clicks "Retract" in `ReviewActionButtons`.

`RetractConfirmModal` opens — blocking, cannot be dismissed by clicking outside:

> "Retraction permanently records that this campaign was incorrectly detected. All API subscribers who received data for this campaign will be notified within 48 hours. This campaign will be tombstoned at its evidence permalink. Type RETRACT to confirm."

Typed confirmation input (`RETRACT` exact match, case-sensitive). Submit only enabled after exact match.

On submit: `POST /campaigns/:id/retract` with `{ retract_reason, review_note }`.

Quorum requirements for retraction are higher than for confirmation (see Section 6). If quorum is not met, same `202 Accepted` flow as above.

On quorum met: campaign transitions to `retracted`. Server triggers retraction cascade (webhook to API subscribers, tombstone at permalink). Toast: "Campaign retracted. API subscriber notifications sent."

State transition: `detected` | `under_review` | `confirmed` | `disputed` → `retracted`

**Step 4 — Defer**

UI action: analyst clicks "Defer 24h".

`POST /campaigns/:id/defer` sets a server-side reminder. Campaign remains in current state. The campaign moves to the bottom of the `CampaignListView` for this analyst for 24 hours. Defer is logged but is not a state transition. No quorum required.

### UI-to-State Transition Map

| UI Action                               | API Call                    | From State               | To State     | Quorum Required |
| --------------------------------------- | --------------------------- | ------------------------ | ------------ | --------------- |
| Open campaign (CampaignDetailView load) | POST /campaigns/:id/open    | detected                 | under_review | No              |
| Click "Confirm CIB"                     | POST /campaigns/:id/confirm | under_review             | confirmed    | Yes (3 or 5)    |
| Click "Dispute" + submit form           | POST /campaigns/:id/dispute | under_review / confirmed | disputed     | Yes (3 or 5)    |
| Type RETRACT + submit                   | POST /campaigns/:id/retract | any                      | retracted    | Yes (always 5)  |
| Click "Defer 24h"                       | POST /campaigns/:id/defer   | any                      | unchanged    | No              |
| Staff action (not in dashboard)         | POST /campaigns/:id/archive | retracted                | archived     | Staff only      |

---

## 5. Evidence Permalink Generation

### When Permalinks Are Available

The "Generate Permalink" button in `CampaignSummaryPanel` is rendered only when `campaign.status === 'confirmed'`. It is absent for campaigns in `detected`, `under_review`, `disputed`, or `retracted` states.

### UI Flow

1. Analyst clicks "Generate Permalink" in `CampaignSummaryPanel`
2. `PermalinkModal` opens
3. The modal calls `GET /campaigns/:id/permalink`
4. The API signs the snapshot server-side (HMAC-SHA256) and returns the permalink URL and a `signed_at` timestamp
5. The modal displays:
   - The permalink URL in a read-only input with a "Copy" button
   - The `signed_at` timestamp
   - A "Verify signature" link pointing to `https://dissipate.io/c/{campaign_id}/verify`
   - The recommended citation format:
     > Dissipate Campaign Intelligence Report, {campaign_id}, confirmed {confirmed_at}, available at {permalink}
   - A preview of what the permalink page shows (aggregate fields only; see below)

The client never computes the HMAC. Signing is always server-side. The client only displays the URL returned by the API.

### What the Permalink Page Shows

The `https://dissipate.io/c/{campaign_id}` page is a separate read-only public view (no auth required). It displays:

| Field                  | Display                                                                               |
| ---------------------- | ------------------------------------------------------------------------------------- |
| Confidence score       | Numeric value at time of confirmation                                                 |
| Narrative summary      | LLM-generated text (no raw post content)                                              |
| Evidence chain summary | Aggregated signal types and counts only (e.g., "47 co-link events, 12 burst windows") |
| Timeline               | First observed / last observed / confirmed timestamps                                 |
| Member account count   | Integer only — no pseudonymized identifiers                                           |
| Confirming analyst     | Display name of the analyst who confirmed                                             |
| Signed at              | ISO 8601 timestamp of HMAC signing                                                    |
| Verify link            | `GET /c/{campaign_id}/verify`                                                         |

The permalink page never shows: raw observation content, pseudonymized account identifiers, individual account data, collector identities, or any data that could identify a natural person.

### Tombstone Display

When a permalink is visited for a `retracted` or `superseded` campaign, the page returns HTTP 200 with tombstone content (never 404 or 410):

`PermalinkTombstone` renders:

```
Campaign {campaign_id} — Retracted

This campaign was retracted on {retracted_at}.
Reason: {retraction_reason}

[Link to superseding campaign, if applicable]

Existing citations to this URL remain valid. The tombstone
is the permanent record for this campaign.
```

The tombstone is displayed by the `PermalinkTombstone` component, which receives `campaign.retracted_at`, `campaign.retraction_reason`, and `campaign.superseded_by_id` as props. The dashboard renders the tombstone in place of `CampaignSummaryPanel` when the API response carries `status: 'retracted'`.

---

## 6. Guardian Governance UI

### GuardianWorkflowPanel

Rendered in `CampaignDetailView` alongside `AnalystReviewPanel`. Visible to all authenticated analysts; interactive only for Guardians (trust_score >= 0.8).

```typescript
// guardian/GuardianWorkflowPanel.hook.ts
interface GuardianWorkflowState {
  currentUserIsGuardian: boolean;
  currentUserIsRecused: boolean;
  votes: GuardianVoteDto[];
  quorumRequired: number;
  quorumMet: boolean;
  panelDiversityScore: number;
  diversityThresholdMet: boolean;
  isEscalatedToStaff: boolean;
  currentUserVote: 'confirmed' | 'retracted' | 'abstained' | null;
}
```

### Guardian Rank Display

The analyst's own rank is displayed in the top navigation bar as a persistent rank badge:

- `StatusBadge` component with rank name and trust score
- Rank colors: Watcher (gray), Scout (blue), Hunter (teal), Sentinel (amber), Guardian (gold)
- Tooltip: "Your trust score: {score}. Guardian rank required: 0.80"

Within `GuardianWorkflowPanel`, other Guardian reviewers are displayed by pseudonym only (never real identity). Each reviewer entry shows: pseudonym, bridging_score_at_review, decision (confirmed/retracted/abstained), and timestamp.

### QuorumCounter

`QuorumCounter` displays the quorum progress for the current transition being attempted:

```
Guardian Votes Required to Confirm
●●○ 2 of 3 required Guardians have voted

Votes so far:
  guardian_abc123   Confirm   bridging: 0.71   2026-05-17 09:14Z
  guardian_def456   Confirm   bridging: 0.63   2026-05-17 09:31Z
  (1 more vote required)
```

For high-confidence campaigns (confidence >= 0.9), the quorum for confirmation/dispute is 5. Retraction always requires 5 Guardians regardless of campaign confidence, because retracting a confirmed campaign is a high-stakes action that must be resistant to minority manipulation:

```
High-confidence campaign: 5 Guardian votes required
●●●○○ 3 of 5 required Guardians have voted
```

The quorum counter updates in real time via socket event `guardian_vote_recorded` on the campaign's socket room.

### Recusal Notice

If the current user's `collector_id` appears in the campaign's contributing observations, the API returns `recused: true` on `GET /campaigns/:id`. The dashboard renders `RecusalNotice` in place of the action buttons:

```
You are recused from reviewing this campaign.

One or more of your observations contributed to this
campaign's detection. To protect the integrity of the
review process, you cannot vote on this campaign.

You can view the campaign summary but not the evidence
details or vote panel.
```

The network graph, evidence feed, and action buttons are all hidden for recused users. Only `CampaignSummaryPanel` (aggregate fields) remains visible.

### DiversityScoreBadge

Displayed within `GuardianWorkflowPanel` when at least 2 votes are present:

```
Panel Diversity Score: 0.67  [above threshold]
```

Color coding:

- Green + "above threshold" when `panel_diversity_score > diversity_threshold` (default 0.4)
- Amber + "approaching threshold" when within 0.1 of threshold
- Red + "below threshold — decision will be forwarded to staff review" when below threshold

Tooltip on badge: "Diversity is measured by normalized entropy across platform affiliation, geographic region, and narrative cluster dimensions of the voting Guardians. A low-diversity panel triggers staff review per Community Notes bridging principles."

### EscalationBanner

When `campaign.escalated_to_staff === true`, `EscalationBanner` renders at the top of `GuardianWorkflowPanel`:

```
[!] This campaign has been escalated to staff arbitration.

A split decision (3/2) was reached with a diverse panel.
Staff review is in progress. Analyst voting is suspended
until staff renders a decision.

Staff decisions are authoritative and are recorded as
immutable events.
```

The action buttons are disabled when the escalation banner is shown.

### Cross-Partisan Diversity Score Calculation (Display Only)

The weighted vote value displayed in the panel:

```
Weighted consensus: {weighted_vote:.2f}  (passes at ≥ 0.66)
```

The UI displays the server-computed value. The formula (`Σ vote_i * bridging_score_i / Σ bridging_score_i`) is not computed client-side.

---

## 7. Live Score Updates

### Socket.IO Connection

`useSocket` is a shared singleton hook that establishes and manages the Socket.IO connection for the session:

```typescript
// shared/hooks/useSocket.hook.ts
interface UseSocketReturn {
  socket: Socket | null;
  connected: boolean;
  lastError: string | null;
}

// Connection established in App.tsx on authenticated render:
// socket = io(WS_GATEWAY_URL, {
//   auth: { token: jwt },
//   transports: ['websocket'],
//   reconnection: true,
//   reconnectionDelay: 1_000,
//   reconnectionDelayMax: 30_000,
//   reconnectionAttempts: Infinity,
// })
```

The socket connects once per session. `useSocket` exposes the singleton via React context (`SocketContext`). Components subscribe to events via `useEffect` with cleanup on unmount. The socket is not a Zustand slice — it is a mutable singleton outside React state.

### Incoming Event Types

```typescript
// shared/types/socket.types.ts

interface ScorePushbackDto {
  type: 'score_update' | 'campaign_alert' | 'model_update';
  entity_type: 'account' | 'observation' | 'campaign';
  entity_id: string;
  scores: {
    automation: number;
    coordination: number;
  };
  campaign?: {
    id: string;
    name: string;
    confidence: number;
  };
  timestamp: string; // ISO 8601
}

interface CampaignAlertDto {
  type: 'campaign_alert';
  campaign_id: string;
  campaign_name: string;
  confidence: number;
  status: CampaignStatus;
  platform_count: number;
  account_count: number;
  timestamp: string;
}

interface GuardianVoteRecordedDto {
  type: 'guardian_vote_recorded';
  campaign_id: string;
  quorum_current: number;
  quorum_required: number;
  panel_diversity_score: number;
  escalated_to_staff: boolean;
  timestamp: string;
}
```

### How Events Update React State

Socket events update the React Query cache directly to avoid duplicate state:

```typescript
// In useCampaignDetail hook:
socket.on('score_update', (event: ScorePushbackDto) => {
  if (event.entity_type === 'campaign' && event.entity_id === campaignId) {
    queryClient.setQueryData(['campaign', campaignId], (old: CampaignDto) => ({
      ...old,
      scores: {
        automation: event.scores.automation,
        coordination: event.scores.coordination,
      },
    }));
  }
});

// In useCampaignList hook (subscribed to analyst:{analyst_id} room, not a global channel):
socket.on('campaign_alert', (event: CampaignAlertDto) => {
  queryClient.invalidateQueries({ queryKey: ['campaigns'] });
  showToast({
    type: 'info',
    title: 'New campaign detected',
    message: `${event.campaign_name} — confidence ${event.confidence.toFixed(2)}`,
    action: { label: 'Review', href: `/campaigns/${event.campaign_id}` },
    duration: 8_000,
  });
});
// Note: CampaignListView receives campaign_alert events via the user's personal
// analyst:{analyst_id} room. CampaignDetailView receives score_update and
// campaign_alert events via the per-campaign campaign:{id} room. These are
// distinct rooms; there is no global campaign_alert broadcast channel.

// In useGuardianWorkflow hook:
socket.on('guardian_vote_recorded', (event: GuardianVoteRecordedDto) => {
  if (event.campaign_id === campaignId) {
    queryClient.invalidateQueries({ queryKey: ['campaign', campaignId] });
  }
});

// FedRecover rollback: server emits 'campaign_state_reset' event when model poisoning detected
// Campaigns previously confirmed by the poisoned model are reset to 'detected'
socket.on('campaign_state_reset', (payload: CampaignStateResetPayload) => {
  const { campaign_ids, reason, model_version } = payload;
  // Show system notification
  toast.warning(
    `${campaign_ids.length} campaign(s) reset to 'detected' due to model integrity failure. ` +
      `Reason: ${reason}. Please re-review affected campaigns.`,
    { duration: 10000 }
  );
  // Invalidate campaign queries to force refetch from server
  queryClient.invalidateQueries({ queryKey: ['campaigns'] });
  campaign_ids.forEach((id) => {
    queryClient.invalidateQueries({ queryKey: ['campaign', id] });
  });
});

interface CampaignStateResetPayload {
  campaign_ids: string[];
  reason: string; // e.g. "FedRecover rollback: model_version ensemble-v1.1.0 failed validation"
  model_version: string;
}
```

### Toast Notifications

High-confidence campaign alerts (`confidence >= 0.8`) show a persistent toast (no auto-dismiss) with an action link to the campaign. Lower confidence alerts auto-dismiss after 8 seconds. Toast rendering is handled by `ToastContainer` mounted in `App.tsx`. Toasts do not block any UI interaction.

### Connection Status Indicator

A persistent indicator in the navigation bar shows socket connection status:

- Green dot + "Live" when connected
- Amber dot + "Reconnecting..." during reconnect
- Red dot + "Disconnected" when all reconnect attempts have failed (see Section 10 for error state detail)

---

## 8. API Integration

All API calls are made through `api.client.ts`, which wraps `fetch` with:

- Base URL from `VITE_API_BASE_URL` environment variable
- `credentials: 'include'` (sends `httpOnly` JWT cookie automatically)
- Response type checking via shared DTO types
- 401 redirect to auth service
- Shared error normalization returning `ApiError { status, message, code }`

### Campaigns API

```typescript
// shared/api/campaigns.api.ts

// GET /campaigns
// Query params: status?, platform?, confidence_min?, confidence_max?, date_from?, date_to?
// Returns: CampaignListDto[]
getCampaigns(filters: CampaignFilters): Promise<CampaignListDto[]>

// GET /campaigns/:id
// Returns: CampaignDto (full detail including network graph data)
getCampaign(id: string): Promise<CampaignDto>

// POST /campaigns/:id/open
// Body: {} (empty)
// Returns: CampaignStateDto
openCampaign(id: string): Promise<CampaignStateDto>

// POST /campaigns/:id/confirm
// Body: { confidence_annotation: number; review_note?: string }
// Returns: CampaignStateDto | QuorumPendingDto
confirmCampaign(id: string, body: ConfirmBody): Promise<CampaignStateDto | QuorumPendingDto>

// POST /campaigns/:id/dispute
// Body: { dispute_reason: DisputeReason; review_note?: string; confidence_annotation: number }
// Returns: CampaignStateDto | QuorumPendingDto
disputeCampaign(id: string, body: DisputeBody): Promise<CampaignStateDto | QuorumPendingDto>

// POST /campaigns/:id/retract
// Body: { retract_reason: string; review_note?: string }
// Returns: CampaignStateDto | QuorumPendingDto
retractCampaign(id: string, body: RetractBody): Promise<CampaignStateDto | QuorumPendingDto>

// POST /campaigns/:id/defer
// Body: {} (empty)
// Returns: { deferred_until: string } // ISO 8601
deferCampaign(id: string): Promise<{ deferred_until: string }>

// GET /campaigns/:id/permalink
// Returns: { url: string; signed_at: string; algorithm: 'HMAC-SHA256' }
getPermalink(id: string): Promise<PermalinkDto>
```

### Trust & Collectors API

```typescript
// shared/api/trust.api.ts

// GET /trust-scores
// Returns: TrustScoreDto[] (all active collectors with scores and anomaly flags)
getTrustScores(): Promise<TrustScoreDto[]>

// shared/api/collectors.api.ts

// GET /collectors
// Returns: CollectorDto[] (pseudonym, rank, trust_score, acceptance_rate, last_contribution_at)
getCollectors(): Promise<CollectorDto[]>
```

### Key DTO Types

```typescript
// shared/types/api.types.ts

type CampaignStatus =
  | 'detected'
  | 'under_review'
  | 'confirmed'
  | 'disputed'
  | 'retracted'
  | 'superseded'
  | 'archived';

// StatusBadge styles for campaign status values (used in CampaignListRow and CampaignSummaryPanel):
// | Status       | Badge color   | Label          |
// |--------------|---------------|----------------|
// | detected     | blue          | Detected       |
// | under_review | amber/yellow  | Under Review   |
// | confirmed    | green         | Confirmed      |
// | disputed     | orange        | Disputed       |
// | retracted    | red           | Retracted      |
// | superseded   | gray          | Superseded     |
// | archived     | gray          | Archived       |

interface CampaignListDto {
  id: string;
  name: string;
  status: CampaignStatus;
  confidence_score: number;
  confidence_breakdown: {
    structural: number;
    temporal: number;
    content: number;
    behavioral: number;
  };
  platforms: Platform[];
  account_count: number;
  observation_count: number;
  first_observed_at: string;
  last_observed_at: string;
  activity_sparkline: number[]; // 14 values, one per day
  primary_narratives: string[];
  dsar_flagged: boolean; // at least one contributing account has an open DSAR
}

interface CampaignDto extends CampaignListDto {
  narrative_summary: string; // LLM-generated, no raw content
  evidence_chain_summary: string; // e.g. "47 co-link events, 12 burst windows"
  confirmed_at?: string;
  confirmed_by?: string; // analyst display name
  retracted_at?: string;
  retraction_reason?: string;
  superseded_by_id?: string;
  peak_activity_at: string;
  primary_hashtags: string[];
  target_entities: string[];
  graph: GraphDto;
  observations_sample: ObservationSampleDto[];
  guardian_review: GuardianReviewDto;
  recused: boolean; // true if current user's collector_id is in contributing observations
  escalated_to_staff: boolean;
  permalink_url?: string; // present only if status = confirmed
}

interface GuardianReviewDto {
  quorum_required: number;
  votes: GuardianVoteDto[];
  panel_diversity_score: number;
  diversity_threshold: number;
  weighted_vote: number;
}

interface GuardianVoteDto {
  guardian_pseudonym: string;
  decision: 'confirmed' | 'retracted' | 'abstained';
  confidence_annotation: number;
  bridging_score_at_review: number;
  timestamp: string;
}

type QuorumPendingDto = {
  quorum_pending: true;
  quorum_current: number;
  quorum_required: number;
  queued_for_staff_review?: boolean;
};

interface GraphDto {
  nodes: GraphNodeDto[];
  edges: GraphEdgeDto[];
  server_image_url?: string; // present if node count > 1,000
}

interface GraphNodeDto {
  id: string;
  pseudonym: string;
  coordination_score: number;
  automation_score: number;
  community_id: number;
  platform: Platform;
}

interface GraphEdgeDto {
  id: string;
  source: string;
  target: string;
  type: EdgeType;
  weight: number;
}

type EdgeType =
  | 'co_timing'
  | 'co_posts_text'
  | 'co_posts_url'
  | 'co_posts_hashtag'
  | 'co_posts_media'
  | 'co_replies_target'
  | 'semantic_similarity'
  | 'cross_platform';

interface ObservationSampleDto {
  id: string;
  platform: Platform;
  author_pseudonym: string;
  observed_at: string;
  text_excerpt: string; // truncated, max 280 chars, no raw content
  coordination_signals: CoordinationSignal[];
  dsar_suppressed: boolean; // score suppressed due to DSAR objection
}

interface TrustScoreDto {
  collector_pseudonym: string;
  trust_score: number;
  rank: Rank;
  acceptance_rate: number;
  consistency_score: number;
  freshness_score: number;
  unique_observation_ratio: number;
  last_contribution_at: string;
  anomaly_flags: AnomalyFlag[];
}

type Rank = 'watcher' | 'scout' | 'hunter' | 'sentinel' | 'guardian';

type Platform = 'x_twitter' | 'telegram' | 'facebook' | 'reddit' | 'tiktok';
```

---

## 9. Data Subject Rights (GDPR Art. 22)

### DSAR-Flagged Accounts in the UI

When an account that contributed observations to a campaign has submitted a DSAR (Data Subject Access Request) or objection, the API sets `dsar_flagged: true` on the `CampaignListDto` and `dsar_suppressed: true` on individual `ObservationSampleDto` entries related to that account.

### Campaign List: DSAR Flag Indicator

In `CampaignListRow`, if `campaign.dsar_flagged === true`, a `DSARFlag` icon is displayed next to the campaign name:

```
[!] 2026-05-15 Vaccine Disinfo   0.74   179   [DSAR]   Review
```

Tooltip on the `[DSAR]` badge: "One or more accounts that contributed observations to this campaign have submitted a data subject access request or objection. Score suppression is in effect for affected observations. Review may be affected."

### Evidence Feed: Score Suppression Indicator

In `CampaignEvidenceFeed`, observations where `dsar_suppressed === true` are rendered with a suppression banner instead of score data:

```
[Score suppressed]
This observation's contribution to campaign scoring has been
suppressed in response to a data subject rights objection.
The observation is retained for audit purposes but does not
contribute to the current confidence score.
```

The `text_excerpt` and `coordination_signals` are still displayed (the objection applies to score contribution, not content display, unless a deletion cascade has occurred — in which case the observation is absent from the API response entirely).

### Objection Workflow Link

At the bottom of `AnalystReviewPanel`, a persistent link is shown when any DSAR flag is present:

```
This campaign has data subject rights objections on file.
Review the objection register before confirming.
[→ Contact privacy@dissipate.io for objection workflow details]
```

This link is informational only. The analyst cannot manage DSAR records from the dashboard. DSAR management is handled by the internal privacy team via the dedicated DSAR workflow.

### Analyst-Initiated Dispute for DSAR Objections

When a data subject objects under Art. 21/22, the internal privacy team routes the objection to the analyst team. The analyst uses the standard `DisputeReasonForm` with reason `data_quality` or `false_positive_organic` and notes referencing the DSAR. No special DSAR-specific UI action is required; the existing dispute workflow is the Art. 22 correction mechanism.

---

## 10. Error States

### API Unavailable

If `GET /campaigns` fails with a network error or 5xx response, `CampaignListView` renders:

```
Unable to load campaigns.
The Dissipate API is not responding.
[Retry] [Check API status → status.dissipate.io]
```

`useAnalystReview` action buttons are disabled with tooltip: "API unavailable. Actions cannot be submitted."

React Query's built-in retry (3 attempts, exponential backoff) runs before the error state is shown. The retry state is surfaced as `isRefetching` on the loading skeleton.

### Socket.IO Disconnected

When `socket.connected === false` and reconnection is in progress:

- Navigation bar: amber dot + "Reconnecting..."
- `CampaignDetailView`: amber banner at top of page: "Live updates paused. Attempting to reconnect..."
- Data is still readable from React Query cache (stale-while-revalidate)
- Action buttons remain enabled; submitted actions go via HTTP (unaffected by socket state)

When all reconnection attempts have been exhausted:

- Navigation bar: red dot + "Disconnected"
- Banner: "Live updates unavailable. Scores and votes shown may be outdated. [Reload page]"

### Guardian Quorum Not Met

This is not an error — it is an expected workflow state. When `POST /campaigns/:id/confirm` returns `QuorumPendingDto`:

`QuorumCounter` updates immediately to reflect the new vote count. `ReviewActionButtons` transitions the "Confirm CIB" button to a disabled state labeled "Vote recorded — awaiting quorum":

```
Vote recorded.
2 of 3 required Guardian votes received.
Waiting for 1 more independent Guardian review.
Your vote: Confirm (confidence: 0.82)
```

The analyst can still navigate away. When the quorum is eventually met (via socket event `guardian_vote_recorded`), a toast notification is shown:

```
Campaign "{name}" — quorum reached. [View campaign]
```

### Insufficient Rank

When the current user's trust_score < 0.8 (not a Guardian):

All action buttons in `ReviewActionButtons` are visible but disabled. Each button shows a tooltip:

```
Guardian rank required for this action.
Your current trust score: {score}
Guardian threshold: 0.80

Your contributions help build your trust score.
Review your contribution history in the Trust Score Dashboard.
```

The campaign remains fully viewable in read-only mode. The analyst can flag individual observations as false positives (`POST /observations/:id/flag`) regardless of rank.

### HyDE Phantom Result

When `HyDEResultCard` renders a result where `entity_id === null` (the hypothetical document matched no real campaign):

```
[HYPOTHETICAL] No matching campaign found.

This result was generated by hypothetical document embedding
and does not correspond to a confirmed or detected campaign
in the Dissipate database. It may indicate a campaign pattern
worth investigating, or it may be a phantom result.

[Search for related campaigns] [Dismiss]
```

---

## 11. Testing Approach

### Unit Tests (Vitest)

All hooks and utility functions are tested in isolation. No component rendering in unit tests.

Key unit test targets:

| File                                                            | Tests                                                                              |
| --------------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| `network/network.util.ts :: buildGraphologyGraph`               | Correct node/edge count, edge type assignment, missing field handling              |
| `campaigns/CampaignListView.hook.ts :: sortCampaigns`           | Sort by confidence, date, status; stable sort on equal values                      |
| `campaigns/CampaignListView.hook.ts :: applyFilters`            | Filter by status, platform, confidence range, date range; empty filter returns all |
| `guardian/GuardianWorkflowPanel.hook.ts :: computeQuorumStatus` | quorumMet true/false; recusal exclusion; diversity threshold check                 |
| `review/AnalystReviewPanel.hook.ts :: submitConfirm`            | Success path; QuorumPendingDto path; 422 validation error path                     |
| `search/HyDESearchBar.hook.ts :: debounce`                      | Does not call API on first keystroke; calls after debounce delay                   |
| `shared/api/campaigns.api.ts`                                   | All endpoints: success, 401 redirect, 5xx error normalization                      |

### Component Tests (React Testing Library)

Test components in isolation against mocked React Query and Zustand state.

Key component test scenarios:

| Component             | Scenario                                                                             |
| --------------------- | ------------------------------------------------------------------------------------ |
| `CampaignListRow`     | Renders sparkline, confidence bar, platform icons, status badge, DSAR flag           |
| `QuorumCounter`       | Renders correct filled/empty dots; updates when props change                         |
| `RecusalNotice`       | Renders when `recused=true`; hides action buttons; shows summary only                |
| `RetractConfirmModal` | Submit disabled until "RETRACT" typed; enabled after exact match; disabled on submit |
| `DSARFlag`            | Renders badge and tooltip; absent when `dsar_flagged=false`                          |
| `HyDEResultCard`      | Always renders HYPOTHETICAL badge; renders phantom notice when `entity_id=null`      |
| `EscalationBanner`    | Renders when `escalated_to_staff=true`; absent otherwise                             |
| `PermalinkButton`     | Renders when `status=confirmed`; absent otherwise                                    |
| `PermalinkTombstone`  | Renders retraction date, reason, superseding link if present                         |

Mock approach: React Query via `@tanstack/react-query` test utilities (`QueryClientProvider` with `defaultOptions: { queries: { retry: false } }`). Zustand via `create` with initial state overrides per test. Socket.IO via `vi.mock('socket.io-client')`.

### E2E Tests (Playwright)

Playwright tests run against a seeded test API environment. Key flows:

**Confirm → Retract cycle:**

```
1. Log in as Guardian analyst (trust_score = 0.92)
2. Navigate to CampaignListView
3. Click campaign with status = 'detected' and confidence = 0.74
4. Assert CampaignDetailView renders all four panels
5. Assert AnalystReviewPanel shows quorum counter "0 of 3 votes"
6. Click "Confirm CIB"
7. Set confidence annotation to 0.80
8. Submit
9. Assert toast: "Vote recorded. Waiting for 2 more Guardian reviews"
10. [Simulate 2 additional Guardian votes via API seeder]
11. Assert socket event received, QuorumCounter updates to "3 of 3"
12. Assert campaign status badge changes to "Confirmed"
13. Assert "Generate Permalink" button appears
14. Click "Retract"
15. Assert RetractConfirmModal opens
16. Assert Submit is disabled before typing
17. Type "RETRACT" in confirmation input
18. Assert Submit enabled
19. Click Submit
20. Assert toast: "Campaign retracted. API subscriber notifications sent."
21. Assert campaign status badge changes to "Retracted"
22. Assert PermalinkButton is gone
23. Navigate to permalink URL
24. Assert tombstone is displayed with retraction reason
```

**DSAR suppression visibility:**

```
1. Log in as Analyst
2. Navigate to a campaign with dsar_flagged = true
3. Assert [DSAR] badge visible on CampaignListRow
4. Open campaign detail
5. Assert "Score suppressed" banner on at least one observation in CampaignEvidenceFeed
6. Assert "data subject rights objections" notice in AnalystReviewPanel
```

**Recusal enforcement:**

```
1. Log in as Guardian analyst whose collector_id is in the campaign's contributing observations
2. Navigate to CampaignDetailView
3. Assert RecusalNotice renders
4. Assert action buttons are not present
5. Assert network graph and evidence feed are not rendered
6. Assert only CampaignSummaryPanel (aggregate fields) is visible
```

### Accessibility Tests (axe-core)

`axe-core` is run via `@axe-core/playwright` in the E2E suite on every key view:

- CampaignListView
- CampaignDetailView (all four panels visible)
- GuardianWorkflowPanel with quorum in progress
- RetractConfirmModal open
- PermalinkModal open
- Tombstone page

All axe violations at `critical` and `serious` severity block CI. `moderate` violations are reported but non-blocking (tracked in backlog).

CoordinationNetworkGraph tabular fallback is tested: assert `role="table"` is present in the DOM alongside the canvas; assert canvas has `aria-hidden="true"`.

---

## 12. Dependencies

### API & Auth Component

All API calls in the dashboard route through the NestJS API & Auth component. The dashboard has no direct database access.

- Issues JWT at login
- Validates JWT on every request (401 if expired or invalid)
- Owns all campaign CRUD, campaign state machine transitions, Guardian vote recording, DSAR flag management, permalink HMAC signing
- Rate limits per API tier: Analyst = 500,000 calls/day, 50 req/sec

The dashboard cannot function without a healthy API & Auth component. All error states in Section 10 ultimately trace to this dependency.

### WebSocket Gateway

NestJS WebSocket Gateway, connected via Socket.IO.

- Receives `ScorePushbackDto`, `CampaignAlertDto`, `GuardianVoteRecordedDto`, `CampaignStateResetPayload` events
- Authenticated via JWT passed in socket `auth` object at connection time
- Multi-pod fan-out via `@socket.io/redis-adapter`

The dashboard degrades gracefully when the WebSocket Gateway is unavailable (socket disconnected state in Section 10). All data remains readable via HTTP polling; only live updates are lost.

### Campaign Detection Engine

The server-side pipeline that produces campaign objects, coordination scores, and bot scores. The dashboard consumes its outputs exclusively via the API and WebSocket Gateway. The detection engine is not directly visible to the dashboard: the dashboard always reads from the API's campaign and score endpoints, which in turn read from the server-side database populated by the detection engine.

The dashboard has no knowledge of RabbitMQ, TimescaleDB, pgvector, or any other detection engine internals.

---

_End of Analyst Dashboard — Global View Frontend Component Spec_
