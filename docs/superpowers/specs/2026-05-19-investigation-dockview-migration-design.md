# Investigation UI — DockviewWorkspace Migration

**Date:** 2026-05-19
**Status:** Approved

## Summary

Migrate both investigation pages (`/investigations` list and `/investigations/[id]` detail) from their current custom layouts to the `DockviewWorkspace` panel system used by every other dashboard page. Investigation type presets (Cyber, Legal, Technical, etc.) configure which panels are shown and how they're arranged.

## Architecture

### Shared Pattern

Both pages follow the same pattern established by home, accounts, campaigns, etc.:

1. A `*.workspace.ts` file defines panels, presets, and preset builder functions
2. The page component maps panel IDs to React components
3. `DockviewWorkspace` handles the header toolbar, panel rendering, layout persistence, and the panel catalog drawer
4. Context providers share page-level data with panels

---

## Investigations List Page (`/investigations`)

### Panels

| Panel ID                | Component                   | Description                                                                            |
| ----------------------- | --------------------------- | -------------------------------------------------------------------------------------- |
| `investigation-list`    | `InvestigationListPanel`    | Card list of investigations with inline empty state + "Create First Investigation" CTA |
| `investigation-filters` | `InvestigationFiltersPanel` | Search, status filter, severity filter, sort key + order                               |
| `investigation-stats`   | `InvestigationStatsPanel`   | Summary stats bar: total, open, in-progress, items, notes                              |

### Context

`InvestigationListFilterProvider` — wraps the page, holds filter/sort state and the query result. Panels consume via `useInvestigationListFilters()`. Same pattern as `AccountFilterProvider`.

### Presets

| Key            | Name         | Description                    | Layout                                      |
| -------------- | ------------ | ------------------------------ | ------------------------------------------- |
| `case-manager` | Case Manager | Default working view           | Filters (30% left) + List (70% right)       |
| `triage`       | Triage       | Quick scan, no filters sidebar | Stats strip (top) + Full-width list (below) |
| `minimal`      | Minimal      | Just the list                  | Full-width list only                        |

### Header

- **Title:** `Investigation Center`
- **Subtitle:** `Manage cases and track analyst findings`
- **Stats:** Total count badge + Open count badge (from context)
- **Actions:** "New Investigation" button (opens existing modal)

### Existing Components Reused

- `InvestigationCard` — moves into its own file, consumed by `InvestigationListPanel`
- `SummaryStatsBar` — becomes `InvestigationStatsPanel`
- `FiltersBar` — becomes `InvestigationFiltersPanel`
- `NewInvestigationModal` — unchanged, triggered from header action button
- `InvestigationsLoadingSkeleton` — replaced by `LoadingSkeleton` in each panel

---

## Investigation Detail Page (`/investigations/[id]`)

### Context

`InvestigationDetailProvider` — wraps the page, provides the investigation query result (`useInvestigation(id)`). Panels consume via `useInvestigationDetailContext()` which exposes `{ investigationId, investigation, isLoading, isError }`.

### Panels

| Panel ID                 | Component                    | Description                                                                                    |
| ------------------------ | ---------------------------- | ---------------------------------------------------------------------------------------------- |
| `evidence-board`         | `EvidenceBoardPanel`         | Grouped evidence items (collapsible by type), pinning, add evidence form                       |
| `investigation-notes`    | `InvestigationNotesPanel`    | Analyst notes feed + add note form                                                             |
| `investigation-timeline` | `InvestigationTimelinePanel` | Chronological activity timeline                                                                |
| `investigation-summary`  | `InvestigationSummaryPanel`  | Case summary: severity, evidence breakdown bar chart, top labels, date range, analyst activity |
| `investigation-actions`  | `InvestigationActionsPanel`  | Close, export report, archive buttons                                                          |

### Presets (Investigation Types)

| Key         | Name                | Description                              | Layout                                                                                                     |
| ----------- | ------------------- | ---------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| `cyber`     | Cyber Investigation | Network-focused case analysis            | Evidence Board (60% left) + Notes (25% right-top) + Timeline (25% right-bottom, tabbed with Summary)       |
| `legal`     | Legal / Compliance  | Evidence chain with detailed annotations | Notes (50% left, dominant for legal annotations) + Evidence Board (50% right-top) + Summary (right-bottom) |
| `technical` | Technical Analysis  | Data-driven with summary stats           | Evidence Board (50% left) + Summary (25% right-top) + Timeline (25% right-bottom)                          |
| `triage`    | Quick Triage        | Fast scan, evidence-first                | Evidence Board (70% left) + Actions + Summary (30% right)                                                  |
| `full`      | Full View           | All panels visible                       | Evidence Board (40% left) + Notes (30% center) + Timeline/Summary (30% right, tabbed)                      |

### Header

- **Title:** Investigation name (from query data)
- **Subtitle:** Status badge text
- **`backHref`:** `/investigations`
- **Stats:** Item count badge + Note count badge
- **Actions:** Status dropdown, severity dropdown, export button

### Banner

The identity bar with editable name, lead analyst, created/updated dates, and item/note counts. This is static content that must not be a draggable panel — uses `WorkspaceConfig.banner`.

### Existing Components Reused

- `EvidenceBoard` (with `CollapsibleGroup`, `EvidenceItem`, `AddItemForm`) — wrapped in `EvidenceBoardPanel`
- `NoteEntry`, `AddNoteForm` — wrapped in `InvestigationNotesPanel`
- `TimelineView` — wrapped in `InvestigationTimelinePanel`
- `SummaryView` — wrapped in `InvestigationSummaryPanel`
- `ActionBar` buttons — split between header actions and `InvestigationActionsPanel`
- `ConfirmDialog` — reused unchanged
- `InvestigationHeader` meta row — becomes the `banner` prop content

---

## File Structure

```
apps/dashboard/src/features/investigations/
  hooks/
    useInvestigations.ts              # existing — unchanged
  context/
    InvestigationDetailContext.tsx     # new — detail page context provider
    InvestigationListFilterContext.tsx # new — list page filter/sort context
  components/
    InvestigationCard.tsx             # extracted from list page
    EvidenceBoardPanel.tsx            # panel wrapper for evidence board
    InvestigationNotesPanel.tsx       # panel wrapper for notes
    InvestigationTimelinePanel.tsx    # panel wrapper for timeline
    InvestigationSummaryPanel.tsx     # panel wrapper for summary
    InvestigationActionsPanel.tsx     # panel wrapper for action buttons
    InvestigationListPanel.tsx        # panel wrapper for card list
    InvestigationFiltersPanel.tsx     # panel wrapper for filters
    InvestigationStatsPanel.tsx       # panel wrapper for stats bar
    InvestigationBanner.tsx           # identity bar for detail page banner
    NewInvestigationModal.tsx         # extracted from list page (unchanged logic)
    ConfirmDialog.tsx                 # extracted from detail page (unchanged)
  investigations-list.workspace.ts   # panels, presets, builders for list page
  investigation-detail.workspace.ts  # panels, presets, builders for detail page
```

## Pages (After)

### `/investigations/page.tsx`

```
InvestigationListFilterProvider
  └── DockviewWorkspace config={listConfig}
        ├── header: "Investigation Center" + stats badges + "New Investigation" button
        └── panels: investigation-list, investigation-filters, investigation-stats
```

### `/investigations/[id]/page.tsx`

```
InvestigationDetailProvider id={id}
  └── DockviewWorkspace config={detailConfig}
        ├── header: investigation name + backHref + status/severity dropdowns
        ├── banner: InvestigationBanner (editable name, meta info)
        └── panels: evidence-board, investigation-notes, investigation-timeline,
                    investigation-summary, investigation-actions
```

## What Changes

- Investigation pages get consistent header toolbar, panel catalog (Cmd+B), layout persistence, and profile switcher
- Investigation type presets let analysts choose layouts matching their workflow
- All existing UI components are preserved — they're extracted and wrapped in `PanelShell`, not rewritten
- The detail page's current 60/40 hardcoded split becomes the "Cyber Investigation" preset default, but now resizable and rearrangeable

## What Doesn't Change

- `useInvestigations.ts` hooks — no API changes
- All mutation hooks (create, update, delete, add item, remove item, toggle pin, add note)
- Card rendering, evidence items, notes, timeline, summary views — same JSX, just wrapped in panel shells
- New Investigation modal, confirm dialogs — extracted but identical
