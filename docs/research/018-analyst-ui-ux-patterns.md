# 018 — Analyst UI/UX Patterns for CTI Platforms

**Date**: 2026-05-17
**Status**: Active
**Tags**: `analyst-UX`, `CTI`, `dashboard`, `visualization`, `human-in-the-loop`, `investigation`

---

## Context

The analyst-facing Global View is the primary commercial product for institutional buyers (trust-and-safety teams, research organizations, journalists, government agencies). Analyst workflows for threat intelligence differ substantially from consumer UX patterns. This document surveys analyst UX design from existing CTI platforms (Maltego, OpenCTI, VirusTotal), academic research on cyber analyst cognition, and visualization techniques for graph-structured threat data.

## 1. Analyst Cognition and Workflow Patterns

### Key Finding

**Analysts operate under high cognitive load. The dominant UX challenge in CTI platforms is not data visualization — it is reducing the number of decisions an analyst must make before reaching actionable conclusions. Good CTI UX pre-filters, summarizes, and ranks before the analyst sees the data.**

### Cognitive Load Research

Analyst needs for cyber threat intelligence (unattributed):

- Analysts need both overview (what is happening broadly?) and drill-down (what exactly are these accounts doing?)
- Zoom-and-filter principle: start with an overview of all campaigns; select one to examine in detail
- Context preservation: when drilling down, maintain visual context of the broader dataset
- Analysts primarily need: timeline of events, list of entities involved, relationship map, confidence scores
- Narrative summaries (natural language) are used as entry points, then analysts verify claims in raw data
- False positives are more damaging than false negatives — analysts prefer high-precision, lower-recall results

### Analyst Task Types for CIB

```
1. Triage: "What is new and important?"
   Time budget: 5-15 minutes/day
   Interface need: Daily digest view, priority-sorted campaign queue

2. Investigation: "Is this real coordination or organic behavior?"
   Time budget: 30 minutes to several hours
   Interface need: Account timeline, network graph, evidence cards

3. Attribution: "Who is responsible for this campaign?"
   Time budget: Hours to days
   Interface need: Cross-platform linking, entity comparison, annotation tools

4. Reporting: "How do I communicate this finding?"
   Time budget: 1-4 hours
   Interface need: Report builder, data export, citation management

5. Monitoring: "Is a known campaign still active?"
   Time budget: Ongoing (background alerts)
   Interface need: Alerting, watchlists, trend sparklines
```

## 2. Campaign Explorer: Primary View

### Key Finding

**The campaign list is the analyst's entry point. Cards or rows with at minimum: campaign name, confidence score, platform icons, account count, first/last activity timestamps, primary narrative tag, and a sparkline of activity over time. Sorting by confidence descending is the default; analysts override as needed.**

### Campaign List Layout

```
┌─────────────────────────────────────────────────────────────────────────┐
│ [🔍 Search campaigns]         [Filter: Status ▼] [Platform ▼] [Date ▼]  │
├─────────────────────────────────────────────────────────────────────────┤
│ Campaign                    Confidence  Accounts  Activity        Status│
├─────────────────────────────────────────────────────────────────────────┤
│ 2026-05 Immigration Wave       0.87       342    ▁▃▅▇▅▃▁▂▅   Confirmed  │
│ X | TG | FB                  10 days             Active                 │
├─────────────────────────────────────────────────────────────────────────┤
│ 2026-04 Health Disinfo         0.72       87     ▁▁▂▃▂▁▁▁▁   Review     │
│ X                             23 days                                   │
├─────────────────────────────────────────────────────────────────────────┤
│ 2026-05 Election Narrative     0.64       213    ▅▇▅▃▁▁▁▁▁   Detected   │
│ TG | TK                       3 days                                    │
└─────────────────────────────────────────────────────────────────────────┘
```

Each row: click to open campaign detail view.
Activity sparkline: 14-day observation count per day. Immediately communicates whether a campaign is escalating, peaking, or dying.

### Campaign Detail View

Four-panel layout (adaptable to two-column on smaller screens):

```
Panel 1: Campaign Summary (top-left)
  - Name, status, confidence breakdown (structural/temporal/content/behavioral)
  - Temporal extent: first activity, last activity, peak activity, duration
  - Platforms, account count, observation count
  - Primary narratives, primary hashtags, target entities
  - Analyst notes, confirmation history

Panel 2: Activity Timeline (top-right)
  - Time-series chart: observation count per hour/day
  - Overlaid: coordination score over time
  - Highlight: peak activity timestamp, first seen, last seen
  - Click on a time point -> filter all panels to that window

Panel 3: Network Graph (bottom-left)
  - Account nodes, typed coordination edges
  - Node size proportional to coordination score
  - Edge color by type (co_timing, co_url, co_text, cross-platform)
  - Click node -> Account detail panel
  - Zoom, pan, lasso select
  - Community highlighting (Leiden algorithm output visualized)

Panel 4: Evidence Feed (bottom-right)
  - Sample observations from this campaign, MMR-deduped
  - Per observation: pseudonymized author, platform icon, timestamp, text excerpt, coordination signals
  - "Flag as false positive" button per observation
  - Export selection as CSV or STIX
```

## 3. Network Graph Visualization

### Key Finding

**Force-directed graph layouts are the standard for coordination networks but fail at scale (>500 nodes). Hierarchical edge bundling and community-level abstractions should be available as fallback layouts for large campaigns. Pre-computing layout positions server-side prevents client-side rendering bottlenecks.**

### Graph Rendering Options

| Library                        | Max nodes (browser) | Edge bundling               | Community coloring     | License |
| ------------------------------ | ------------------- | --------------------------- | ---------------------- | ------- |
| **Cytoscape.js**               | ~2,000              | Extension (cytoscape-euler) | Built-in style mapping | MIT     |
| **Sigma.js v2**                | ~10,000 (WebGL)     | No                          | Custom rendering       | MIT     |
| **D3.js force**                | ~1,000              | d3-chord                    | Manual                 | BSD     |
| **Graphology + Sigma**         | ~10,000             | Via layouts                 | Via node attributes    | MIT     |
| **Gephi (server-side export)** | Unlimited (server)  | Yes                         | Yes                    | AGPL    |

For Dissipate: use **Graphology + Sigma.js v2** for in-browser rendering (handles the typical 50-500 node campaign graph within browser). For campaigns with >1,000 nodes, serve a pre-rendered SVG or PNG from server-side Gephi/NetworkX rendering.

### Edge Type Visual Encoding

```
Edge type            Color           Style
co_timing            Red             Solid
co_posts_text        Orange          Dashed
co_posts_url         Yellow          Dotted
co_posts_hashtag     Light yellow    Dotted
co_posts_media       Purple          Solid
co_replies_target    Blue            Dashed
semantic_similarity  Gray            Thin solid
cross_platform       Bright green    Thick solid
```

Consistent color-type mapping allows analysts to recognize coordination types at a glance without reading labels.

### Pre-Attentive Visual Encodings

Per Colin Ware's "Information Visualization" (4th ed., 2020) — pre-attentive attributes process in <200ms:

- **Position**: cluster accounts by community (Leiden result)
- **Size**: node size = coordination_score (larger = more suspicious)
- **Color hue**: community membership (Leiden color assignment)
- **Color saturation**: automation_score (more saturated = more bot-like)
- **Shape**: platform icon shape overlaid on node (circles for X, squares for Reddit, etc.)

### Edge Bundling for Dense Graphs

When coordination density is high, individual edges become unreadable. Hierarchical edge bundling groups edges by source/target community, rendering a curved bundle between communities rather than individual edges. Recommended when edge count exceeds 2,000.

## 4. Account Timeline and Evidence View

### Key Finding

**The account timeline is the analyst's most-used view during investigation. It must show: all observed posts in chronological order, bot/coordination scores over time, campaign membership, and comparison to other accounts in the same cluster — all on a single scrollable page.**

### Account Timeline Layout

```
Account: @pseudonym_abc123 | Platform: X | Coordination Score: 0.82
Account created: 2025-11-15 | First seen: 2026-04-01 | Followers: 234

[Score Timeline]
0.0 ─────────────────────────────────────── 1.0
Apr 1  Apr 8  Apr 15  Apr 22  Apr 29  May 6  May 13
        ╭────────────────────────────────╮
Score:  │  0.3 → 0.5 → 0.6 → 0.7 → 0.82│
        ╰────────────────────────────────╯

[Coordination Network: 12 edges to 8 other accounts]
[View in network graph]

[Observation Timeline]
──────────────────────────────────────────────────
2026-05-16 14:32:01  POST  "Breaking: new data on..."
  co_timing: matches 4 other accounts ±3s
  co_url: URL shared by 12 accounts within 45 min
  [View similar posts] [Flag]

2026-05-16 14:31:58  POST  "Share this now..."
  co_timing: matches 7 other accounts ±2s
  text_hash_match: 9 identical posts
  [View similar posts] [Flag]
──────────────────────────────────────────────────
```

### Comparison View

Side-by-side comparison of 2-4 accounts suspected of being in the same cluster:

```
                Account A        Account B        Account C
Created:        2025-11-10       2025-11-12       2025-11-09
Bot score:      0.78             0.81             0.74
Co-timing:      47 edges         53 edges         39 edges
Overlapping:    Yes (same campaign)
Posting rhythm: [sparkline]      [sparkline]      [sparkline]
```

Temporal posting rhythm comparison is particularly effective: coordinated accounts show synchronized posting patterns that are visually obvious in aligned sparklines.

## 5. Alert and Notification System

### Key Finding

**Analyst alerting must be configurable and not flood the channel. Volume-based thresholds and narrative watchlists (alert me when new campaign matches 'immigration' narratives) are the two most-requested features in threat intelligence platform surveys.**

### Alert Configuration

```
Watchlist alerts:
  - Narrative category: ["immigration", "election_integrity"]
  - Platform: ["x_twitter", "telegram"]
  - Coordination score threshold: > 0.7
  - Account count threshold: > 50
  - Frequency: at most 1 alert per 4 hours per campaign

Campaign status alerts:
  - Campaign X moved to: under_review
  - Campaign Y coordination score crossed: 0.8
  - Campaign Z is no longer active (last activity >48h ago)

Daily digest:
  - New campaigns detected (last 24h)
  - Campaigns with significant score change (>0.1)
  - Campaigns confirmed or retracted by analysts
```

### Delivery Channels

| Channel             | Use case                                 | Implementation                    |
| ------------------- | ---------------------------------------- | --------------------------------- |
| In-app notification | Real-time, analyst is logged in          | WebSocket push via NestJS gateway |
| Email               | Analyst is offline; daily digest         | NestJS MailService + SES/SendGrid |
| Webhook             | Integration with Slack, Teams, PagerDuty | HTTP POST to configured endpoint  |
| TAXII feed update   | CTI platform integration                 | Polled by CTI platform client     |

## 6. Export and Reporting

### Key Finding

**Analysts need to produce publishable reports that strip all pseudonymized data and replace it with aggregated descriptions. Report generation must be a one-click operation with a review step, not a manual copy-paste task.**

### Export Formats

| Format                | Audience               | Content                                                                     |
| --------------------- | ---------------------- | --------------------------------------------------------------------------- |
| PDF report            | Public publication     | Campaign summary, narrative analysis, timeline chart, anonymized statistics |
| STIX bundle           | CTI platforms          | Full STIX 2.1 bundle (per docs/research/016)                                |
| CSV                   | Spreadsheet analysis   | Observation-level data (pseudonymized fields only)                          |
| JSON                  | Developer integration  | Campaign object with all fields                                             |
| GraphML               | Graph analysis (Gephi) | Edge list with typed attributes                                             |
| Network visualization | Embedded in reports    | SVG/PNG of the coordination graph                                           |

### AI-Assisted Report Drafting

Per the spec's LLM enrichment pipeline: the server-side LLM (Ollama + large model) generates a campaign narrative summary when the analyst requests a report:

```
Input: campaign object (aggregated statistics, narratives, coordination types, timeline)
Output: 2-3 paragraph natural language summary suitable for public publication
  - Describes coordination characteristics without naming individual accounts
  - Uses only aggregated statistics (342 accounts, 12,847 observations)
  - Flags confidence level and analyst review status
  - Includes standard caveats about limitations of automated detection
```

Analyst reviews, edits, and approves before export. LLM output is never published automatically.

## 7. Human-in-the-Loop Review Queue

### Key Finding

**High-coordination campaigns with confidence below the auto-confirm threshold (0.85) enter a human review queue. The review interface must present all evidence compactly enough that an analyst can make a confirmation decision within 5-10 minutes per campaign.**

### Review Queue Interface

```
[Review Queue — 14 campaigns awaiting review]
Sorted by: confidence desc | Platform: all | Status: detected

Campaign: 2026-05-15 Vaccine Disinfo Cluster    Score: 0.74    2 days old
Platforms: X (156 accounts) | TG (23 accounts)
Primary narratives: health, misinformation
Strongest signals: co_timing (avg 2.3s), co_posts_url (87% URL overlap)

[Quick Evidence] [View Full] [Confirm CIB] [Flag False Positive] [Defer 24h]

Quick Evidence panel:
  - Top 3 most-connected accounts (with typing: automation score, edge count)
  - Top 5 coordination edges (strongest by weight)
  - Activity spike chart
  - 3 sample posts (MMR-deduped, showing text_excerpt and signals)
```

The "Quick Evidence" panel provides enough signal for an initial determination without requiring the analyst to open the full campaign view. For clear-cut cases (obvious bot cluster), this reduces decision time to under 2 minutes.

## Sources

- [Colin Ware — Information Visualization (4th ed., 2020)](https://www.elsevier.com/books/information-visualization/ware/978-0-12-812875-6)
- [Cytoscape.js](https://cytoscape.org/cytoscape.js-home/)
- [Sigma.js v2](https://www.sigmajs.org/)
- [Graphology](https://graphology.github.io/)
- [D3.js](https://d3js.org/)
- [OpenCTI Platform UI](https://www.opencti.io/)
- [Maltego Graph Intelligence Platform](https://www.maltego.com/)
- [VirusTotal Graph](https://support.virustotal.com/hc/en-us/articles/360003463511)
- [MMR — Carbonell & Goldstein (SIGIR 1998)](https://dl.acm.org/doi/10.1145/290941.291025)
- [Abraham et al. — Promoting research on CTI sharing in ecosystems (Oxford, 2025)](https://academic.oup.com/cybersecurity/article/11/1/tyaf016/8244123)
- [Leiden Algorithm (Nature Scientific Reports, 2019)](https://www.nature.com/articles/s41598-019-41695-z)
