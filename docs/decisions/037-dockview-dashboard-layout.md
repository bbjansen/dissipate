# ADR-037: Dockview Dashboard Layout

**Date**: 2026-05-19
**Status**: Accepted
**Deciders**: Dissipate Core Team
**Category**: Technical

## Context

Dissipate's dashboard presents multiple concurrent data views: campaign timelines, account risk profiles, trust score distributions, network graphs, alert feeds, and audit logs. Users need to arrange these views side-by-side, resize them, and switch between analytical contexts without losing their layout state.

Traditional page-based navigation (one view per route) forces users to context-switch between tabs or navigate back and forth. A panel-based layout — similar to an IDE — allows multiple views to coexist in a single viewport with user-controlled arrangement.

Three React panel layout libraries were evaluated:

**react-mosaic**: Provides a tiling window manager with drag-and-drop split panes. However, it has limited API surface for programmatic layout control, no built-in tab support within panels, and its last major release predates React 18's concurrent features.

**flexlayout-react**: Offers a comprehensive model-based layout system with tabs, borders, and splitters. Its API is complex and tightly coupled to its internal model representation, making it difficult to integrate with React's state management patterns. The styling system uses CSS classes that conflict with Tailwind.

**dockview-react**: Provides an IDE-style panel system with tabs, groups, drag-and-drop, split views, and a clean React API. It supports programmatic layout creation via `DockviewApi`, serialization/deserialization for layout persistence, and custom tab components. The library is actively maintained and designed for React 18+.

## Decision

Use `dockview-react` as the panel layout system for the Dissipate dashboard. All dashboard pages that require multi-panel layouts render through a shared `DockviewWorkspace` component.

### DockviewWorkspace Component

The `DockviewWorkspace` component (`apps/dashboard/src/shared/components/DockviewWorkspace.tsx`) provides:

- **Panel registry**: Each page defines its available panels as a `components` map (panel ID to React component). Panels are registered with Dockview at workspace initialization.
- **Preset layouts**: Each page defines a `buildPreset` function that programmatically creates a default panel arrangement using `DockviewApi.addPanel` and `DockviewApi.addGroup`. Presets provide sensible default layouts for first-time visitors.
- **Layout persistence**: Layouts are serialized to `localStorage` using a key scoped to the page ID (`dissipate:dockview_layout:<pageId>`). On subsequent visits, the saved layout is restored. If saved layout references panels that no longer exist in the registry (due to code changes), orphaned panels are stripped before restoration.
- **Custom tab components**: A `DissipateTab` component replaces Dockview's default tab with project-styled tabs. Group-level actions (maximize, close group) are rendered via a `GroupActions` component.

### Per-Page Workspace Configs

Each dashboard page (e.g., `/home`, `/shield`, `/radar`, `/campaigns`) defines a workspace configuration that specifies its panel components and preset layout. The workspace config is a TypeScript module that exports:

```typescript
export const homeWorkspace = {
  pageId: 'home',
  components: { overview: OverviewPanel, activity: ActivityPanel, ... },
  buildPreset: (api: DockviewApi, presetKey: string) => { ... },
}
```

This keeps panel definitions co-located with the feature code that renders them, while the `DockviewWorkspace` component handles lifecycle, persistence, and chrome.

### Panel Communication

Panels communicate via React context and shared state (Zustand stores), not through Dockview's internal event system. This keeps panel logic decoupled from the layout library — panels can be rendered outside Dockview (e.g., in tests or mobile layouts) without modification.

## Consequences

### Positive

- Users can arrange dashboard panels to match their analytical workflow. A researcher investigating a campaign can place the campaign timeline, account graph, and cognitive analysis side-by-side without navigating between pages.
- Layout persistence means users do not need to reconfigure their workspace on every visit. The layout state survives page reloads and browser restarts.
- The preset layout system provides a sensible default for first-time users while allowing full customization once they are familiar with the interface.
- Panel registry pattern makes adding new panels to a page a single-file change: add the component to the workspace config's `components` map.

### Negative

- Dockview adds a runtime dependency (~45KB gzipped) and introduces a layout abstraction layer that developers must understand to work on dashboard features.
- Layout serialization creates a coupling between saved layouts and the panel registry. If a panel is renamed or removed, existing saved layouts reference a panel that no longer exists. The orphan-stripping logic handles this gracefully but produces a layout that differs from what the user saved.
- The IDE-style panel layout is unfamiliar to users who expect traditional page-based navigation. Onboarding must explain the panel concept and how to reset to default layouts.

### Neutral

- Dockview's drag-and-drop, split, and tab features are available to all pages that use `DockviewWorkspace`. Pages that do not need multi-panel layouts can render a single full-width panel within the workspace, maintaining visual consistency without layout complexity.
- The `DockviewWorkspace` component is the sole integration point with the dockview-react library. If the library is replaced in the future, only this component and the per-page workspace configs need to change; individual panel components are unaffected.
