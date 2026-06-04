# Dashboard Narrative Presets Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace today's per-page Dockview presets with question-driven narrative presets, grouped under NARRATIVES / ADVANCED in the panel-catalog drawer, with size-aware density and lucide-react icons.

**Architecture:** Per-page `*.workspace.ts` files own their narrative presets and builder functions. Shared infra in `apps/dashboard/src/shared/components/` provides extended types (`PanelDefinition.size`, `LayoutPresetDefinition.group`, `LayoutPresetDefinition.requiredTier`), grouped rendering in `PanelCatalogDrawer`, a lucide icon renderer, and a reusable `buildAllWidgets` helper. The `useLayoutProfiles` hook and `LayoutProfileSwitcher` are unchanged — user-forked layouts continue to work.

**Tech Stack:** Next.js 14 app router · React 18 · TypeScript · Dockview (`dockview-react`) · lucide-react 0.460 · vitest 1.6 · React Testing Library · pnpm workspace.

**Spec:** `docs/superpowers/specs/2026-06-02-dashboard-narrative-presets-design.md`

---

## File Structure

**New files:**

- `apps/dashboard/src/shared/components/LucideIcon.tsx` — small component that resolves a lucide icon name string to the corresponding React component, falling back to a generic square when the name is unknown.
- `apps/dashboard/src/shared/workspaces/buildAllWidgets.ts` — generic builder that lays out every panel in a workspace as the "All Widgets" preset (large widgets stacked left, medium 2-col centre, small 3-col right).
- `apps/dashboard/src/shared/workspaces/__tests__/buildAllWidgets.test.ts` — unit test for the helper using a Dockview API stub.

**Modified shared files:**

- `apps/dashboard/src/shared/components/PanelCatalogDrawer.tsx` — extend `PanelDefinition` with required `size` field; extend `LayoutPresetDefinition` with optional `group` and `requiredTier` fields; render presets in NARRATIVES / ADVANCED sections; accept optional `currentTier?: number` prop to filter tier-locked presets; render icons through `LucideIcon`.
- `apps/dashboard/src/shared/components/DockviewWorkspace.tsx` — pass through `currentTier` to `PanelCatalogDrawer` (defaults undefined for non-Shield).

**Modified per-page files (one task each):**

- `apps/dashboard/src/features/accounts/account-detail.workspace.ts`
- `apps/dashboard/src/features/campaigns/campaign-detail.workspace.ts`
- `apps/dashboard/src/features/entities/entity-detail.workspace.ts`
- `apps/dashboard/src/features/investigations/investigation-detail.workspace.ts`
- `apps/dashboard/src/features/home/home.workspace.ts`
- `apps/dashboard/src/features/activity/activity.workspace.ts`
- `apps/dashboard/src/features/alerts/alerts.workspace.ts`
- `apps/dashboard/src/features/shield/shield.workspace.ts` _(adds `requiredTier` on the Tier-2 narrative)_
- `apps/dashboard/src/features/radar/radar.workspace.ts`
- `apps/dashboard/src/features/accounts/accounts.workspace.ts`
- `apps/dashboard/src/features/campaigns/campaigns.workspace.ts`
- `apps/dashboard/src/features/entities/entities.workspace.ts`
- `apps/dashboard/src/features/audit/audit.workspace.ts`
- `apps/dashboard/src/features/network/network.workspace.ts`
- `apps/dashboard/src/features/investigations/investigations-list.workspace.ts`

Each per-page task: replace `*_PRESETS`, replace `build*Preset` switch + builder functions, **add a new exported `*_DEFAULT_PRESET` const** to the workspace file (does not exist today — `defaultPreset` is hardcoded in `*.page.tsx`), add the `'all-widgets'` case, add `size` to every entry in `*_PANELS`, replace SVG-path icons with lucide names. **Also update the corresponding `apps/dashboard/src/features/<area>/<name>.page.tsx`** (or `app/<route>/page.tsx`) to import and use the new const instead of the hardcoded string.

**Untouched by this plan:** `apps/dashboard/src/features/workspace/workspace.workspace.ts` (deferred per spec §4.16), `useLayoutProfiles.hook.ts`, `LayoutProfileSwitcher.tsx`.

**Conventions:**

- All test files live next to the source: `foo.test.ts(x)` next to `foo.ts(x)`. Run with `pnpm --filter @dissipate/dashboard test -- <path>` from repo root, or `pnpm test -- <path>` from `apps/dashboard/`.
- Commits use conventional commit format. No co-author trailer.
- All icon strings in `PanelDefinition.icon` and `LayoutPresetDefinition.icon` are lucide kebab-case names (e.g. `'shield-alert'`, `'message-circle'`). The `LucideIcon` component handles resolution.

---

## Phase 1 — Shared infrastructure

### Task 1: Extend `PanelDefinition` and `LayoutPresetDefinition` types

**Files:**

- Modify: `apps/dashboard/src/shared/components/PanelCatalogDrawer.tsx:9-22`
- Test: `apps/dashboard/src/shared/components/PanelCatalogDrawer.types.test.ts` (new)

- [ ] **Step 1: Write the failing test**

Create `apps/dashboard/src/shared/components/PanelCatalogDrawer.types.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import type { PanelDefinition, LayoutPresetDefinition } from './PanelCatalogDrawer';

describe('PanelCatalogDrawer types', () => {
  it('PanelDefinition requires size field', () => {
    const panel: PanelDefinition = {
      id: 'x',
      title: 'X',
      description: 'X',
      category: 'X',
      icon: 'square',
      size: 'small',
    };
    expect(panel.size).toBe('small');
  });

  it('LayoutPresetDefinition accepts optional group and requiredTier', () => {
    const preset: LayoutPresetDefinition = {
      key: 'k',
      name: 'N',
      description: 'D',
      icon: 'square',
      group: 'narrative',
      requiredTier: 2,
    };
    expect(preset.group).toBe('narrative');
    expect(preset.requiredTier).toBe(2);
  });

  it('LayoutPresetDefinition is backwards compatible without group/requiredTier', () => {
    const preset: LayoutPresetDefinition = {
      key: 'k',
      name: 'N',
      description: 'D',
      icon: 'square',
    };
    expect(preset.key).toBe('k');
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cd apps/dashboard && pnpm test -- src/shared/components/PanelCatalogDrawer.types.test.ts`
Expected: type error — `size` is not in `PanelDefinition`, `group` and `requiredTier` are not in `LayoutPresetDefinition`.

- [ ] **Step 3: Update the types**

Edit `apps/dashboard/src/shared/components/PanelCatalogDrawer.tsx` lines 9-22:

```ts
export interface PanelDefinition {
  id: string;
  title: string;
  description: string;
  category: string;
  icon: string; // lucide-react icon name (kebab-case)
  size: 'small' | 'medium' | 'large';
}

export interface LayoutPresetDefinition {
  key: string;
  name: string;
  description: string;
  icon: string; // lucide-react icon name (kebab-case)
  group?: 'narrative' | 'advanced';
  requiredTier?: number;
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `cd apps/dashboard && pnpm test -- src/shared/components/PanelCatalogDrawer.types.test.ts`
Expected: PASS.

The existing tsc check will now fail for every `*.workspace.ts` that omits `size` on its panels. That's expected — those will be fixed in their per-page tasks. To keep the build green during the transition, run:

```bash
cd apps/dashboard && pnpm tsc --noEmit
```

Expected: many `Property 'size' is missing` errors. Acceptable until Task 17 is complete. The plan addresses every workspace file by Task 21.

- [ ] **Step 5: Commit**

```bash
git add apps/dashboard/src/shared/components/PanelCatalogDrawer.tsx \
        apps/dashboard/src/shared/components/PanelCatalogDrawer.types.test.ts
git commit -m "feat(dashboard): extend Panel/Preset types with size, group, requiredTier"
```

---

### Task 2: Build `LucideIcon` component

**Files:**

- Create: `apps/dashboard/src/shared/components/LucideIcon.tsx`
- Test: `apps/dashboard/src/shared/components/LucideIcon.test.tsx`

- [ ] **Step 1: Write the failing test**

Create `apps/dashboard/src/shared/components/LucideIcon.test.tsx`:

```tsx
import { describe, expect, it } from 'vitest';
import { render } from '@testing-library/react';
import { LucideIcon } from './LucideIcon';

describe('LucideIcon', () => {
  it('renders known lucide name as svg', () => {
    const { container } = render(<LucideIcon name="shield-alert" className="h-4 w-4" />);
    const svg = container.querySelector('svg');
    expect(svg).toBeTruthy();
    expect(svg?.getAttribute('class')).toContain('h-4 w-4');
  });

  it('renders fallback square for unknown name', () => {
    const { container } = render(<LucideIcon name="not-a-real-icon" />);
    const svg = container.querySelector('svg');
    expect(svg).toBeTruthy();
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cd apps/dashboard && pnpm test -- src/shared/components/LucideIcon.test.tsx`
Expected: FAIL — `LucideIcon` not found.

- [ ] **Step 3: Implement `LucideIcon`**

Create `apps/dashboard/src/shared/components/LucideIcon.tsx`:

```tsx
'use client';

import { Square, icons, type LucideIcon as LucideIconType } from 'lucide-react';

interface Props {
  name: string;
  className?: string;
  strokeWidth?: number;
}

function toPascalCase(kebab: string): string {
  return kebab
    .split('-')
    .map((s) => s.charAt(0).toUpperCase() + s.slice(1))
    .join('');
}

export function LucideIcon({ name, className, strokeWidth = 1.5 }: Props) {
  const pascal = toPascalCase(name) as keyof typeof icons;
  const Component: LucideIconType = (icons[pascal] as LucideIconType) ?? Square;
  return <Component className={className} strokeWidth={strokeWidth} />;
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `cd apps/dashboard && pnpm test -- src/shared/components/LucideIcon.test.tsx`
Expected: PASS (both cases).

- [ ] **Step 5: Commit**

```bash
git add apps/dashboard/src/shared/components/LucideIcon.tsx \
        apps/dashboard/src/shared/components/LucideIcon.test.tsx
git commit -m "feat(dashboard): add LucideIcon shared renderer with fallback"
```

---

### Task 3: Render preset icons through `LucideIcon` and group sections in the drawer

**Files:**

- Modify: `apps/dashboard/src/shared/components/PanelCatalogDrawer.tsx`
- Test: `apps/dashboard/src/shared/components/PanelCatalogDrawer.test.tsx` (new)

- [ ] **Step 1: Write the failing test**

Create `apps/dashboard/src/shared/components/PanelCatalogDrawer.test.tsx`:

```tsx
import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import {
  PanelCatalogDrawer,
  type LayoutPresetDefinition,
  type PanelDefinition,
} from './PanelCatalogDrawer';

const panels: PanelDefinition[] = [
  { id: 'p1', title: 'Panel 1', description: '', category: 'C', icon: 'square', size: 'small' },
];

const presets: LayoutPresetDefinition[] = [
  {
    key: 'narr-1',
    name: 'First question?',
    description: 'd1',
    icon: 'help-circle',
    group: 'narrative',
  },
  {
    key: 'narr-2',
    name: 'Second question?',
    description: 'd2',
    icon: 'help-circle',
    group: 'narrative',
  },
  {
    key: 'all',
    name: 'All Widgets',
    description: 'every panel',
    icon: 'layout-grid',
    group: 'advanced',
  },
  {
    key: 'locked',
    name: 'Tier 2 only',
    description: 'gated',
    icon: 'lock',
    group: 'narrative',
    requiredTier: 2,
  },
];

describe('PanelCatalogDrawer', () => {
  const noop = () => {};

  it('renders presets under NARRATIVES and ADVANCED section headers', () => {
    render(
      <PanelCatalogDrawer
        open
        onClose={noop}
        panels={panels}
        openPanelIds={new Set()}
        onTogglePanel={noop}
        presets={presets}
        onApplyPreset={noop}
        onResetLayout={noop}
      />
    );
    // Click into the Presets tab
    screen.getByRole('button', { name: /Presets/i }).click();
    expect(screen.getByText(/NARRATIVES/)).toBeTruthy();
    expect(screen.getByText(/ADVANCED/)).toBeTruthy();
  });

  it('hides tier-locked presets when currentTier is below requiredTier', () => {
    render(
      <PanelCatalogDrawer
        open
        onClose={noop}
        panels={panels}
        openPanelIds={new Set()}
        onTogglePanel={noop}
        presets={presets}
        onApplyPreset={noop}
        onResetLayout={noop}
        currentTier={1}
      />
    );
    screen.getByRole('button', { name: /Presets/i }).click();
    expect(screen.queryByText('Tier 2 only')).toBeNull();
    expect(screen.getByText('First question?')).toBeTruthy();
  });

  it('shows tier-locked presets when currentTier meets requiredTier', () => {
    render(
      <PanelCatalogDrawer
        open
        onClose={noop}
        panels={panels}
        openPanelIds={new Set()}
        onTogglePanel={noop}
        presets={presets}
        onApplyPreset={noop}
        onResetLayout={noop}
        currentTier={2}
      />
    );
    screen.getByRole('button', { name: /Presets/i }).click();
    expect(screen.getByText('Tier 2 only')).toBeTruthy();
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cd apps/dashboard && pnpm test -- src/shared/components/PanelCatalogDrawer.test.tsx`
Expected: FAIL — drawer does not yet render group headers, does not accept `currentTier`, and presets are flat.

- [ ] **Step 3: Implement grouped rendering and tier filtering**

Edit `apps/dashboard/src/shared/components/PanelCatalogDrawer.tsx`. Two changes:

a) Add `currentTier` to `Props` (around line 24-33):

```ts
interface Props {
  open: boolean;
  onClose: () => void;
  panels: PanelDefinition[];
  openPanelIds: Set<string>;
  onTogglePanel: (panel: PanelDefinition) => void;
  presets: LayoutPresetDefinition[];
  onApplyPreset: (key: string) => void;
  onResetLayout: () => void;
  currentTier?: number;
}
```

Update the function signature and destructure `currentTier` (around line 39-47).

b) Replace the presets-tab body (lines 263-318) with grouped rendering. Find:

```tsx
{activeTab === 'presets' && (
  <div className="p-3 space-y-2">
    <p className="px-1 text-[10px] text-content-muted">
      Apply a preset to rearrange all panels for a specific workflow.
      Your current layout will be replaced.
    </p>

    {presets.map((preset) => (
      <button
        key={preset.key}
```

Replace the whole block (including the closing of the presets tab — lines 263 to where the conditional closes near line 320) with:

```tsx
{
  activeTab === 'presets' && (
    <div className="p-3 space-y-3">
      <p className="px-1 text-[10px] text-content-muted">
        Apply a preset to rearrange all panels for a specific question. Your current layout will be
        replaced.
      </p>

      {(['narrative', 'advanced'] as const).map((group) => {
        const groupPresets = presets.filter((p) => {
          const presetGroup = p.group ?? 'narrative';
          if (presetGroup !== group) return false;
          if (typeof p.requiredTier === 'number' && (currentTier ?? 1) < p.requiredTier)
            return false;
          return true;
        });
        if (groupPresets.length === 0) return null;
        return (
          <div key={group} className="space-y-1.5">
            <div className="px-1 text-[10px] font-semibold uppercase tracking-widest text-content-muted">
              {group === 'narrative' ? 'Narratives' : 'Advanced'}
            </div>
            {groupPresets.map((preset) => (
              <button
                key={preset.key}
                onClick={() => {
                  onApplyPreset(preset.key);
                  onClose();
                }}
                className="group flex w-full items-start gap-3 rounded-lg px-3 py-3 text-left transition-all hover:bg-white/[0.04]"
              >
                <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-surface-card-hover group-hover:bg-border">
                  <LucideIcon
                    name={preset.icon}
                    className="h-4 w-4 text-content-secondary group-hover:text-accent"
                  />
                </div>
                <div className="flex-1">
                  <span className="text-xs font-semibold text-content group-hover:text-content">
                    {preset.name}
                  </span>
                  <p className="mt-0.5 text-[10px] text-content-muted leading-tight">
                    {preset.description}
                  </p>
                </div>
                <LucideIcon
                  name="chevron-right"
                  className="mt-1 h-3.5 w-3.5 shrink-0 text-content-muted group-hover:text-content-secondary"
                />
              </button>
            ))}
          </div>
        );
      })}

      <div className="mt-4 border-t border-border pt-3">
        <button
          onClick={() => {
            onResetLayout();
            onClose();
          }}
          className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-border px-3 py-2 text-xs text-content-muted transition-colors hover:border-red-500/30 hover:text-red-400"
        >
          <LucideIcon name="rotate-ccw" className="h-3.5 w-3.5" />
          Reset to Default
        </button>
      </div>
    </div>
  );
}
```

Add the import at the top of the file (after the existing imports):

```ts
import { LucideIcon } from './LucideIcon';
```

c) Also replace the panel-row icon rendering (around line 210-218). Find:

```tsx
<svg
  className={`h-3.5 w-3.5 ${isOpen ? 'text-cyan-400' : 'text-content-muted'}`}
  fill="none"
  viewBox="0 0 24 24"
  stroke="currentColor"
  strokeWidth={1.5}
>
  <path strokeLinecap="round" strokeLinejoin="round" d={panel.icon} />
</svg>
```

Replace with:

```tsx
<LucideIcon
  name={panel.icon}
  className={`h-3.5 w-3.5 ${isOpen ? 'text-cyan-400' : 'text-content-muted'}`}
/>
```

- [ ] **Step 4: Run test to verify it passes**

Run: `cd apps/dashboard && pnpm test -- src/shared/components/PanelCatalogDrawer.test.tsx`
Expected: PASS (3 tests).

- [ ] **Step 5: Commit**

```bash
git add apps/dashboard/src/shared/components/PanelCatalogDrawer.tsx \
        apps/dashboard/src/shared/components/PanelCatalogDrawer.test.tsx
git commit -m "feat(dashboard): group presets by section and gate by tier in catalog drawer"
```

---

### Task 4: Thread `currentTier` through `DockviewWorkspace`

**Files:**

- Modify: `apps/dashboard/src/shared/components/DockviewWorkspace.tsx`

- [ ] **Step 1: Identify the prop surface**

Read `apps/dashboard/src/shared/components/DockviewWorkspace.tsx` and locate the place where `PanelCatalogDrawer` is rendered (around line 502). Currently:

```tsx
<PanelCatalogDrawer
  open={drawerOpen}
  onClose={() => setDrawerOpen(false)}
  panels={config.panels}
  openPanelIds={openPanelIds}
  onTogglePanel={togglePanel}
  presets={config.presets}
  onApplyPreset={applyPreset}
  onResetLayout={resetLayout}
/>
```

- [ ] **Step 2: Add `currentTier` prop to the workspace component**

Find the props interface for the exported `DockviewWorkspace` component (search for `interface DockviewWorkspaceProps` or the props parameter destructure). Add `currentTier?: number`:

```ts
interface DockviewWorkspaceProps {
  config: WorkspaceConfig;
  guestPanels?: string[];
  currentTier?: number;
  // ...existing props
}
```

Destructure it in the component signature.

- [ ] **Step 3: Pass `currentTier` to `PanelCatalogDrawer`**

```tsx
<PanelCatalogDrawer
  open={drawerOpen}
  onClose={() => setDrawerOpen(false)}
  panels={config.panels}
  openPanelIds={openPanelIds}
  onTogglePanel={togglePanel}
  presets={config.presets}
  onApplyPreset={applyPreset}
  onResetLayout={resetLayout}
  currentTier={currentTier}
/>
```

- [ ] **Step 4: Verify types compile**

Run: `cd apps/dashboard && pnpm tsc --noEmit src/shared/components/DockviewWorkspace.tsx 2>&1 | grep -v "is missing the following properties from type 'PanelDefinition'"`

Expected: only the pre-existing `Property 'size' is missing` errors from workspace files (those are addressed later). No new errors specific to `DockviewWorkspace.tsx`.

- [ ] **Step 5: Commit**

```bash
git add apps/dashboard/src/shared/components/DockviewWorkspace.tsx
git commit -m "feat(dashboard): pass currentTier prop through DockviewWorkspace to drawer"
```

---

### Task 5: Build the shared `buildAllWidgets` helper

**Files:**

- Create: `apps/dashboard/src/shared/workspaces/buildAllWidgets.ts`
- Create: `apps/dashboard/src/shared/workspaces/buildAllWidgets.test.ts`

- [ ] **Step 1: Write the failing test**

Create `apps/dashboard/src/shared/workspaces/buildAllWidgets.test.ts`:

```ts
import { describe, expect, it, vi } from 'vitest';
import { buildAllWidgets } from './buildAllWidgets';
import type { PanelDefinition } from '@/shared/components/PanelCatalogDrawer';

function stubApi() {
  const calls: any[] = [];
  return {
    addPanel: vi.fn((opts: any) => {
      calls.push(opts);
      return { id: opts.id };
    }),
    calls,
  };
}

const panels: PanelDefinition[] = [
  { id: 'big-graph', title: 'Graph', description: '', category: '', icon: 'square', size: 'large' },
  { id: 'big-feed', title: 'Feed', description: '', category: '', icon: 'square', size: 'large' },
  { id: 'med-heat', title: 'Heat', description: '', category: '', icon: 'square', size: 'medium' },
  {
    id: 'med-chart',
    title: 'Chart',
    description: '',
    category: '',
    icon: 'square',
    size: 'medium',
  },
  { id: 'small-1', title: 'S1', description: '', category: '', icon: 'square', size: 'small' },
  { id: 'small-2', title: 'S2', description: '', category: '', icon: 'square', size: 'small' },
  { id: 'small-3', title: 'S3', description: '', category: '', icon: 'square', size: 'small' },
  { id: 'small-4', title: 'S4', description: '', category: '', icon: 'square', size: 'small' },
];

describe('buildAllWidgets', () => {
  it('adds every panel exactly once', () => {
    const api = stubApi();
    buildAllWidgets(api as any, panels);
    const ids = api.calls.map((c) => c.id).sort();
    expect(ids).toEqual([
      'big-feed',
      'big-graph',
      'med-chart',
      'med-heat',
      'small-1',
      'small-2',
      'small-3',
      'small-4',
    ]);
  });

  it('places large widgets first as roots (no referencePanel)', () => {
    const api = stubApi();
    buildAllWidgets(api as any, panels);
    const firstLarge = api.calls.find((c) => c.id === 'big-graph');
    expect(firstLarge.position).toBeUndefined();
  });

  it('places mediums to the right of the large stack', () => {
    const api = stubApi();
    buildAllWidgets(api as any, panels);
    const firstMedium = api.calls.find((c) => c.id === 'med-heat');
    expect(firstMedium.position?.direction).toBe('right');
  });

  it('omits any panel without size', () => {
    const api = stubApi();
    const withMissing = [
      ...panels,
      { id: 'no-size', title: 'X', description: '', category: '', icon: 'square' } as any,
    ];
    buildAllWidgets(api as any, withMissing);
    const ids = api.calls.map((c) => c.id);
    expect(ids).not.toContain('no-size');
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cd apps/dashboard && pnpm test -- src/shared/workspaces/buildAllWidgets.test.ts`
Expected: FAIL — `buildAllWidgets` not found.

- [ ] **Step 3: Implement the builder**

Create `apps/dashboard/src/shared/workspaces/buildAllWidgets.ts`:

```ts
import type { DockviewApi } from 'dockview-react';
import type { PanelDefinition } from '@/shared/components/PanelCatalogDrawer';

/**
 * Lay out every panel in the workspace as a non-tabbed grid.
 * Large widgets stack vertically on the left, mediums in a 2-column block
 * to the right, smalls in a 3-column block to the right of that.
 */
export function buildAllWidgets(api: DockviewApi, panels: PanelDefinition[]): void {
  const large = panels.filter((p) => p.size === 'large');
  const medium = panels.filter((p) => p.size === 'medium');
  const small = panels.filter((p) => p.size === 'small');

  let lastLeft: { id: string } | null = null;
  for (const p of large) {
    const opts: any = { id: p.id, component: p.id, title: p.title };
    if (lastLeft) opts.position = { referencePanel: lastLeft.id, direction: 'below' };
    lastLeft = api.addPanel(opts);
  }

  let firstMedium: { id: string } | null = null;
  let mediumRowAnchor: { id: string } | null = null;
  for (let i = 0; i < medium.length; i++) {
    const p = medium[i];
    const opts: any = { id: p.id, component: p.id, title: p.title };
    if (!firstMedium) {
      if (lastLeft) opts.position = { referencePanel: lastLeft.id, direction: 'right' };
      firstMedium = api.addPanel(opts);
      mediumRowAnchor = firstMedium;
    } else if (i % 2 === 1) {
      opts.position = { referencePanel: mediumRowAnchor!.id, direction: 'right' };
      api.addPanel(opts);
    } else {
      const next = api.addPanel({
        ...opts,
        position: { referencePanel: mediumRowAnchor!.id, direction: 'below' },
      });
      mediumRowAnchor = next;
    }
  }

  const mediumAnchor = firstMedium ?? lastLeft;
  let firstSmall: { id: string } | null = null;
  let smallRowAnchor: { id: string } | null = null;
  for (let i = 0; i < small.length; i++) {
    const p = small[i];
    const opts: any = { id: p.id, component: p.id, title: p.title };
    if (!firstSmall) {
      if (mediumAnchor) opts.position = { referencePanel: mediumAnchor.id, direction: 'right' };
      firstSmall = api.addPanel(opts);
      smallRowAnchor = firstSmall;
    } else if (i % 3 !== 0) {
      opts.position = { referencePanel: smallRowAnchor!.id, direction: 'right' };
      api.addPanel(opts);
    } else {
      const next = api.addPanel({
        ...opts,
        position: { referencePanel: smallRowAnchor!.id, direction: 'below' },
      });
      smallRowAnchor = next;
    }
  }
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `cd apps/dashboard && pnpm test -- src/shared/workspaces/buildAllWidgets.test.ts`
Expected: PASS (4 tests).

- [ ] **Step 5: Commit**

```bash
git add apps/dashboard/src/shared/workspaces/buildAllWidgets.ts \
        apps/dashboard/src/shared/workspaces/buildAllWidgets.test.ts
git commit -m "feat(dashboard): add shared buildAllWidgets helper for advanced preset"
```

---

## Phase 2 — The three messy detail pages

> **Per-page task pattern** (applies to Tasks 6–20):
>
> 1. Write a unit test for `*_PANELS`, `*_PRESETS`, `*_DEFAULT_PRESET`, and each `build*Preset()` case asserting the expected panel IDs are added.
> 2. Run it — fail.
> 3. Rewrite the workspace file:
>    - Add `size: 'small' | 'medium' | 'large'` to every entry in `*_PANELS`.
>    - Swap each panel's `icon` from SVG path string to a lucide icon name (e.g. `'shield-alert'`, `'table'`, `'share-2'`). Use sensible defaults; `LucideIcon` falls back to a square if a name is unknown.
>    - Replace `*_PRESETS` with the new narrative entries (each has `group: 'narrative'`) plus an `'all-widgets'` entry with `group: 'advanced'`. Add `requiredTier` only for Shield's Tier-2 preset (Task 13).
>    - Add a new exported `*_DEFAULT_PRESET` string const matching the ⭐ default key.
>    - Rewrite `build*Preset()` switch with new builder functions for each narrative and an `'all-widgets'` case that calls `buildAllWidgets(api, *_PANELS)`.
> 4. Update the consumer page file (`apps/dashboard/src/features/<area>/<name>.page.tsx` or `apps/dashboard/src/app/<route>/page.tsx`) to import the new `*_DEFAULT_PRESET` const and use it in place of the hardcoded `defaultPreset: '<old-key>'` string.
> 5. Run test — pass. Commit workspace + page together.
>
> **Standard test scaffold (copy into each per-page test):**
>
> ```ts
> import { describe, expect, it, vi } from 'vitest'
> import {
>   <UPPER>_PANELS,
>   <UPPER>_PRESETS,
>   <UPPER>_DEFAULT_PRESET,
>   build<Camel>Preset,
> } from './<file>.workspace'
>
> function stubApi() {
>   const ids: string[] = []
>   return {
>     addPanel: vi.fn((opts: any) => { ids.push(opts.id); return { id: opts.id } }),
>     ids,
>   }
> }
>
> describe('<file>.workspace', () => {
>   it('every panel declares a size', () => {
>     for (const p of <UPPER>_PANELS) expect(['small','medium','large']).toContain(p.size)
>   })
>   it('exposes the documented preset keys', () => {
>     expect(<UPPER>_PRESETS.map((p) => p.key).sort()).toEqual([/* list from narrative table */].sort())
>   })
>   it('default preset is <key>', () => {
>     expect(<UPPER>_DEFAULT_PRESET).toBe('<key>')
>   })
>   it('all-widgets preset is in the advanced group', () => {
>     expect(<UPPER>_PRESETS.find((p) => p.key === 'all-widgets')?.group).toBe('advanced')
>   })
>   // ...one `it()` per narrative asserting the panel IDs added by the builder...
>   it('all-widgets adds every registered panel', () => {
>     const api = stubApi()
>     build<Camel>Preset(api as any, 'all-widgets')
>     expect(api.ids.sort()).toEqual(<UPPER>_PANELS.map((p) => p.id).sort())
>   })
> })
> ```
>
> **Naming convention check:** existing workspace files use `SCREAMING_SNAKE_CASE` exports (e.g. `AUDIT_PANELS`, `AUDIT_PRESETS`, `buildAuditPreset`). Keep that. When adding `<UPPER>_DEFAULT_PRESET`, follow the same convention for the file at hand.

The narratives, default keys, and widget lists for each page come from `docs/superpowers/specs/2026-06-02-dashboard-narrative-presets-design.md` §4. Tests below cite the spec section.

---

### Task 6: Rewrite `entity-detail.workspace.ts`

**Files:**

- Modify: `apps/dashboard/src/features/entities/entity-detail.workspace.ts`
- Test: `apps/dashboard/src/features/entities/entity-detail.workspace.test.ts` (new)

**Narratives (from spec §4.9):**

| Key                    | Name                              | Widgets                                                           | Default  |
| ---------------------- | --------------------------------- | ----------------------------------------------------------------- | -------- |
| `what-connected-to`    | What is this entity connected to? | `entity-graph`, `entity-cooccurrences`▶`entity-type-distribution` | ⭐       |
| `who-talks-about-this` | Who is talking about this?        | `entity-accounts`, `entity-platforms`, `entity-mentions`          |          |
| `how-is-it-framed`     | How is this being framed?         | `entity-sentiment`, `entity-tags`, `entity-cooccurrences`         |          |
| `all-widgets`          | All Widgets                       | every panel                                                       | advanced |

- [ ] **Step 1: Write the failing test**

Create `apps/dashboard/src/features/entities/entity-detail.workspace.test.ts`:

```ts
import { describe, expect, it, vi } from 'vitest';
import {
  ENTITY_DETAIL_PANELS,
  ENTITY_DETAIL_PRESETS,
  ENTITY_DETAIL_DEFAULT_PRESET,
  buildEntityDetailPreset,
} from './entity-detail.workspace';

function stubApi() {
  const ids: string[] = [];
  return {
    addPanel: vi.fn((opts: any) => {
      ids.push(opts.id);
      return { id: opts.id };
    }),
    ids,
  };
}

describe('entity-detail.workspace', () => {
  it('every panel declares a size', () => {
    for (const p of ENTITY_DETAIL_PANELS) {
      expect(['small', 'medium', 'large']).toContain(p.size);
    }
  });

  it('exposes 4 presets (3 narratives + all-widgets)', () => {
    expect(ENTITY_DETAIL_PRESETS.map((p) => p.key).sort()).toEqual([
      'all-widgets',
      'how-is-it-framed',
      'what-connected-to',
      'who-talks-about-this',
    ]);
  });

  it('default is what-connected-to', () => {
    expect(ENTITY_DETAIL_DEFAULT_PRESET).toBe('what-connected-to');
  });

  it('all-widgets preset is in the advanced group', () => {
    const adv = ENTITY_DETAIL_PRESETS.find((p) => p.key === 'all-widgets');
    expect(adv?.group).toBe('advanced');
  });

  it('what-connected-to adds graph + cooccurrences + type-distribution', () => {
    const api = stubApi();
    buildEntityDetailPreset(api as any, 'what-connected-to');
    expect(api.ids.sort()).toEqual([
      'entity-cooccurrences',
      'entity-graph',
      'entity-type-distribution',
    ]);
  });

  it('who-talks-about-this adds accounts + platforms + mentions', () => {
    const api = stubApi();
    buildEntityDetailPreset(api as any, 'who-talks-about-this');
    expect(api.ids.sort()).toEqual(['entity-accounts', 'entity-mentions', 'entity-platforms']);
  });

  it('how-is-it-framed adds sentiment + tags + cooccurrences', () => {
    const api = stubApi();
    buildEntityDetailPreset(api as any, 'how-is-it-framed');
    expect(api.ids.sort()).toEqual(['entity-cooccurrences', 'entity-sentiment', 'entity-tags']);
  });

  it('all-widgets adds every registered panel', () => {
    const api = stubApi();
    buildEntityDetailPreset(api as any, 'all-widgets');
    expect(api.ids.sort()).toEqual(ENTITY_DETAIL_PANELS.map((p) => p.id).sort());
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cd apps/dashboard && pnpm test -- src/features/entities/entity-detail.workspace.test.ts`
Expected: FAIL — exported names don't match (e.g. current export is `ENTITY_DETAIL_PRESETS` keys `overview`, `graph-focus`, `data-view`).

- [ ] **Step 3: Rewrite `entity-detail.workspace.ts`**

Open the file. Replace `ENTITY_DETAIL_PANELS` so every entry has a lucide `icon` and a `size`. Sizes per the spec:

- `entity-graph` — `large`
- `entity-cooccurrences` — `medium`
- `entity-mentions` — `medium`
- `entity-tags` — `small`
- `entity-platforms` — `small`
- `entity-accounts` — `medium`
- `entity-sentiment` — `medium`
- `entity-type-distribution` — `small`

Replace `ENTITY_DETAIL_PRESETS`:

```ts
export const ENTITY_DETAIL_PRESETS: LayoutPresetDefinition[] = [
  {
    key: 'what-connected-to',
    name: 'What is this entity connected to?',
    description: 'Graph hero, co-occurrences and type distribution alongside.',
    icon: 'share-2',
    group: 'narrative',
  },
  {
    key: 'who-talks-about-this',
    name: 'Who is talking about this?',
    description: 'Top mentioning accounts, platform split, mention counts.',
    icon: 'users',
    group: 'narrative',
  },
  {
    key: 'how-is-it-framed',
    name: 'How is this being framed?',
    description: 'Sentiment over time with tag cloud and entity context.',
    icon: 'message-circle',
    group: 'narrative',
  },
  {
    key: 'all-widgets',
    name: 'All Widgets',
    description: 'Every entity panel, no tabs.',
    icon: 'layout-grid',
    group: 'advanced',
  },
];

export const ENTITY_DETAIL_DEFAULT_PRESET = 'what-connected-to';
```

Replace `buildEntityDetailPreset`:

```ts
import { buildAllWidgets } from '@/shared/workspaces/buildAllWidgets';

export function buildEntityDetailPreset(api: DockviewApi, presetKey: string) {
  switch (presetKey) {
    case 'what-connected-to':
      return buildWhatConnectedTo(api);
    case 'who-talks-about-this':
      return buildWhoTalksAbout(api);
    case 'how-is-it-framed':
      return buildHowFramed(api);
    case 'all-widgets':
      return buildAllWidgets(api, ENTITY_DETAIL_PANELS);
    default:
      return buildWhatConnectedTo(api);
  }
}

function buildWhatConnectedTo(api: DockviewApi) {
  const graph = api.addPanel({
    id: 'entity-graph',
    component: 'entity-graph',
    title: 'Co-occurrence Graph',
  });
  const co = api.addPanel({
    id: 'entity-cooccurrences',
    component: 'entity-cooccurrences',
    title: 'Co-occurring Entities',
    position: { referencePanel: graph.id, direction: 'below' },
  });
  api.addPanel({
    id: 'entity-type-distribution',
    component: 'entity-type-distribution',
    title: 'Co-occurring Types',
    position: { referencePanel: co.id, direction: 'within' },
    inactive: true,
  });
}

function buildWhoTalksAbout(api: DockviewApi) {
  const accounts = api.addPanel({
    id: 'entity-accounts',
    component: 'entity-accounts',
    title: 'Top Mentioning Accounts',
  });
  api.addPanel({
    id: 'entity-platforms',
    component: 'entity-platforms',
    title: 'Platform Breakdown',
    position: { referencePanel: accounts.id, direction: 'right' },
  });
  api.addPanel({
    id: 'entity-mentions',
    component: 'entity-mentions',
    title: 'Mention Distribution',
    position: { referencePanel: accounts.id, direction: 'below' },
  });
}

function buildHowFramed(api: DockviewApi) {
  const sentiment = api.addPanel({
    id: 'entity-sentiment',
    component: 'entity-sentiment',
    title: 'Sentiment Over Time',
  });
  api.addPanel({
    id: 'entity-tags',
    component: 'entity-tags',
    title: 'Entity Tag Cloud',
    position: { referencePanel: sentiment.id, direction: 'below' },
  });
  api.addPanel({
    id: 'entity-cooccurrences',
    component: 'entity-cooccurrences',
    title: 'Co-occurring Entities',
    position: { referencePanel: sentiment.id, direction: 'right' },
  });
}
```

- [ ] **Step 4: Update the consumer page to use the new default**

Edit `apps/dashboard/src/features/entities/entity-detail.page.tsx`. Find the existing import from `entity-detail.workspace` (around line 14) and add `ENTITY_DETAIL_DEFAULT_PRESET` to it. Then around line 107 replace `defaultPreset: 'overview'` with `defaultPreset: ENTITY_DETAIL_DEFAULT_PRESET`.

- [ ] **Step 5: Run test to verify it passes**

Run: `cd apps/dashboard && pnpm test -- src/features/entities/entity-detail.workspace.test.ts`
Expected: PASS (8 tests).

- [ ] **Step 6: Commit**

```bash
git add apps/dashboard/src/features/entities/entity-detail.workspace.ts \
        apps/dashboard/src/features/entities/entity-detail.workspace.test.ts \
        apps/dashboard/src/features/entities/entity-detail.page.tsx
git commit -m "feat(dashboard): rewrite entity-detail presets as question-driven narratives"
```

---

### Task 7: Rewrite `account-detail.workspace.ts`

**Files:**

- Modify: `apps/dashboard/src/features/accounts/account-detail.workspace.ts`
- Test: `apps/dashboard/src/features/accounts/account-detail.workspace.test.ts` (new)

**Narratives (from spec §4.5):**

| Key                        | Name                             | Widgets                                                                         | Default  |
| -------------------------- | -------------------------------- | ------------------------------------------------------------------------------- | -------- |
| `is-this-a-threat`         | Is this account a threat?        | `threat-profile`, `score-card`, `posting-pattern`▶`behavior-fingerprint`        | ⭐       |
| `who-they-coordinate-with` | Who are they coordinating with?  | `coordination-network`, `edge-list`▶`campaign-list`, `network-mini`             |          |
| `what-they-amplify`        | What are they amplifying?        | `narrative-breakdown`, `tactic-usage`, `hashtag-cloud`, `observation-timeline`  |          |
| `how-they-evolved`         | How have they evolved over time? | `score-history`, `engagement-chart`, `activity-calendar`▶`observation-timeline` |          |
| `all-widgets`              | All Widgets                      | every panel                                                                     | advanced |

Sizes:

- `large`: `coordination-network`, `network-mini`, `observation-timeline`, `engagement-chart`, `score-history`
- `medium`: `threat-profile`, `posting-pattern`, `behavior-fingerprint`, `narrative-breakdown`, `tactic-usage`, `edge-list`, `campaign-list`, `entity-panel`, `demographic-profile`, `activity-calendar`, `hashtag-cloud`
- `small`: `score-card`, `language-profile`, `risk-timeline`

- [ ] **Step 1: Write the failing test**

Create `apps/dashboard/src/features/accounts/account-detail.workspace.test.ts` modeled on the Task 6 test. Assert:

```ts
import { describe, expect, it, vi } from 'vitest';
import {
  ACCOUNT_DETAIL_PANELS,
  ACCOUNT_DETAIL_PRESETS,
  ACCOUNT_DETAIL_DEFAULT_PRESET,
  buildAccountDetailPreset,
} from './account-detail.workspace';

function stubApi() {
  const ids: string[] = [];
  return {
    addPanel: vi.fn((opts: any) => {
      ids.push(opts.id);
      return { id: opts.id };
    }),
    ids,
  };
}

describe('account-detail.workspace', () => {
  it('every panel declares a size', () => {
    for (const p of ACCOUNT_DETAIL_PANELS) expect(['small', 'medium', 'large']).toContain(p.size);
  });
  it('exposes 5 presets', () => {
    expect(ACCOUNT_DETAIL_PRESETS.map((p) => p.key).sort()).toEqual([
      'all-widgets',
      'how-they-evolved',
      'is-this-a-threat',
      'what-they-amplify',
      'who-they-coordinate-with',
    ]);
  });
  it('default is is-this-a-threat', () => {
    expect(ACCOUNT_DETAIL_DEFAULT_PRESET).toBe('is-this-a-threat');
  });
  it('is-this-a-threat adds threat-profile, score-card, posting-pattern, behavior-fingerprint', () => {
    const api = stubApi();
    buildAccountDetailPreset(api as any, 'is-this-a-threat');
    expect(api.ids.sort()).toEqual([
      'behavior-fingerprint',
      'posting-pattern',
      'score-card',
      'threat-profile',
    ]);
  });
  it('who-they-coordinate-with adds coordination-network, edge-list, campaign-list, network-mini', () => {
    const api = stubApi();
    buildAccountDetailPreset(api as any, 'who-they-coordinate-with');
    expect(api.ids.sort()).toEqual([
      'campaign-list',
      'coordination-network',
      'edge-list',
      'network-mini',
    ]);
  });
  it('what-they-amplify adds narrative-breakdown, tactic-usage, hashtag-cloud, observation-timeline', () => {
    const api = stubApi();
    buildAccountDetailPreset(api as any, 'what-they-amplify');
    expect(api.ids.sort()).toEqual([
      'hashtag-cloud',
      'narrative-breakdown',
      'observation-timeline',
      'tactic-usage',
    ]);
  });
  it('how-they-evolved adds score-history, engagement-chart, activity-calendar, observation-timeline', () => {
    const api = stubApi();
    buildAccountDetailPreset(api as any, 'how-they-evolved');
    expect(api.ids.sort()).toEqual([
      'activity-calendar',
      'engagement-chart',
      'observation-timeline',
      'score-history',
    ]);
  });
  it('all-widgets adds every registered panel', () => {
    const api = stubApi();
    buildAccountDetailPreset(api as any, 'all-widgets');
    expect(api.ids.sort()).toEqual(ACCOUNT_DETAIL_PANELS.map((p) => p.id).sort());
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cd apps/dashboard && pnpm test -- src/features/accounts/account-detail.workspace.test.ts`
Expected: FAIL.

- [ ] **Step 3: Rewrite the workspace file**

Apply the per-page pattern from Task 6. Use icons `shield-alert` (threat), `users` (coordination), `megaphone` (amplify), `trending-up` (evolved), `layout-grid` (all-widgets).

Tab groupings (use Dockview `direction: 'within'` + `inactive: true`):

- `is-this-a-threat`: hero `threat-profile` (left), `score-card` (right), `posting-pattern` (below), `behavior-fingerprint` (tabbed within `posting-pattern`).
- `who-they-coordinate-with`: hero `coordination-network` (top), `edge-list` (below-left), `campaign-list` (tabbed within `edge-list`), `network-mini` (right of `edge-list`).
- `what-they-amplify`: 2×2 grid — `narrative-breakdown` (top-left), `tactic-usage` (top-right), `hashtag-cloud` (bottom-left), `observation-timeline` (bottom-right).
- `how-they-evolved`: `score-history` (top), `engagement-chart` (below), `activity-calendar` (below + right of engagement), `observation-timeline` (tabbed within `activity-calendar`).
- `all-widgets`: delegate to `buildAllWidgets(api, ACCOUNT_DETAIL_PANELS)`.

`ACCOUNT_DETAIL_DEFAULT_PRESET = 'is-this-a-threat'`.

- [ ] **Step 4: Run test to verify it passes**

Run: `cd apps/dashboard && pnpm test -- src/features/accounts/account-detail.workspace.test.ts`
Expected: PASS (9 tests).

- [ ] **Step 5: Commit**

```bash
git add apps/dashboard/src/features/accounts/account-detail.workspace.ts \
        apps/dashboard/src/features/accounts/account-detail.workspace.test.ts
git commit -m "feat(dashboard): rewrite account-detail presets as question-driven narratives"
```

---

### Task 8: Rewrite `campaign-detail.workspace.ts`

**Files:**

- Modify: `apps/dashboard/src/features/campaigns/campaign-detail.workspace.ts`
- Test: `apps/dashboard/src/features/campaigns/campaign-detail.workspace.test.ts` (new)

**Narratives (from spec §4.7):**

| Key                     | Name                        | Widgets                                                                         | Default  |
| ----------------------- | --------------------------- | ------------------------------------------------------------------------------- | -------- |
| `what-is-this-campaign` | What is this campaign?      | `campaign-summary`, `campaign-threat`, `campaign-evidence`▶`campaign-network`   | ⭐       |
| `how-serious`           | How serious is this?        | `campaign-threat`, `campaign-confidence`, `campaign-tactics`▶`campaign-signals` |          |
| `who-is-involved`       | Who is involved?            | `campaign-network`, `campaign-evidence`, `campaign-related`, `campaign-overlap` |          |
| `what-to-do`            | What should we do about it? | `campaign-workflow`, `campaign-ioc`, `campaign-summary`, `campaign-evidence`    |          |
| `all-widgets`           | All Widgets                 | every panel                                                                     | advanced |

Sizes:

- `large`: `campaign-evidence`, `campaign-network`, `campaign-timeline`, `campaign-evolution`, `campaign-notes`
- `medium`: `campaign-summary`, `campaign-threat`, `campaign-tactics`, `campaign-related`, `campaign-overlap`, `campaign-ioc`, `campaign-confidence`, `campaign-workflow`, `campaign-signals`
- `small`: `campaign-botscore`

- [ ] **Step 1–5:** Apply the per-page test/implementation pattern from Task 6. Default = `what-is-this-campaign`. Icons: `target` (what-is), `gauge` (serious), `network` (involved), `clipboard-check` (what-to-do).

Commit message: `feat(dashboard): rewrite campaign-detail presets as question-driven narratives`

---

## Phase 3 — Investigation detail

### Task 9: Rewrite `investigation-detail.workspace.ts`

**Files:**

- Modify: `apps/dashboard/src/features/investigations/investigation-detail.workspace.ts`
- Test: `apps/dashboard/src/features/investigations/investigation-detail.workspace.test.ts` (new)

**Narratives (from spec §4.13):**

| Key                 | Name                            | Widgets                                                                    | Default  |
| ------------------- | ------------------------------- | -------------------------------------------------------------------------- | -------- |
| `evidence-gathered` | What evidence have we gathered? | `evidence-board`, `investigation-notes`▶`investigation-timeline`           | ⭐       |
| `case-overview`     | What's the case overview?       | `investigation-summary`, `investigation-timeline`, `investigation-actions` |          |
| `write-up`          | Write up the findings           | `investigation-notes`, `evidence-board`, `investigation-summary`           |          |
| `all-widgets`       | All Widgets                     | every panel                                                                | advanced |

Sizes: `evidence-board` large; `investigation-notes` large; `investigation-timeline` medium; `investigation-summary` medium; `investigation-actions` small.

Icons: `folder-search` (evidence-gathered), `eye` (case-overview), `pencil-line` (write-up).

Apply the per-page pattern. Default = `evidence-gathered`.

Commit message: `feat(dashboard): rewrite investigation-detail presets as question-driven narratives`

---

## Phase 4 — High-traffic pages

### Task 10: Rewrite `home.workspace.ts`

**Files:**

- Modify: `apps/dashboard/src/features/home/home.workspace.ts`
- Test: `apps/dashboard/src/features/home/home.workspace.test.ts` (new)

**Narratives (from spec §4.1):**

| Key                | Name                                      | Widgets                                                                     | Default  |
| ------------------ | ----------------------------------------- | --------------------------------------------------------------------------- | -------- |
| `threat-landscape` | What's the state of the threat landscape? | `kpi-cards`, `risk-matrix`, `recent-alerts`, `insights`, `campaign-heatmap` | ⭐       |
| `worst-actors`     | Who are the worst actors right now?       | `top-suspicious`, `risk-matrix`, `score-distribution`, `campaign-heatmap`   |          |
| `pipeline-health`  | Is the data pipeline healthy?             | `kpi-cards`, `collector-health`, `throughput`, `recent-alerts`              |          |
| `is-my-feed-safe`  | Is my own feed safe?                      | `personal-threat`, `recent-alerts`, `insights`, `score-distribution`        |          |
| `all-widgets`      | All Widgets                               | every panel                                                                 | advanced |

Sizes:

- `large`: `recent-alerts`, `insights`, `top-suspicious`, `personal-threat`
- `medium`: `risk-matrix`, `collector-health`, `throughput`, `campaign-heatmap`, `score-distribution`
- `small`: `kpi-cards`

Icons: `radar` (landscape), `alert-triangle` (worst-actors), `activity` (pipeline-health), `user-check` (my-feed).

Default = `threat-landscape`. Apply per-page pattern.

Commit message: `feat(dashboard): rewrite home presets as question-driven narratives`

---

### Task 11: Rewrite `activity.workspace.ts`

**Files:**

- Modify: `apps/dashboard/src/features/activity/activity.workspace.ts`
- Test: `apps/dashboard/src/features/activity/activity.workspace.test.ts` (new)

**Narratives (from spec §4.2):**

| Key                   | Name                              | Widgets                                                                                            | Default  |
| --------------------- | --------------------------------- | -------------------------------------------------------------------------------------------------- | -------- |
| `whats-happening-now` | What's happening right now?       | `activity-feed`, `threat-gauge`, `threat-levels`, `tactic-frequency`, `narrative-categories`       | ⭐       |
| `narratives-evolving` | How are narratives evolving?      | `narrative-timeline`, `narrative-categories`▶`tactic-heatmap`, `tactic-frequency`, `activity-feed` |          |
| `where-is-threat`     | Where is the threat coming from?  | `threat-map`, `threat-gauge`, `threat-levels`, `tactic-frequency`                                  |          |
| `pipeline-healthy`    | Is the analysis pipeline healthy? | `pipeline-kanban`, `threat-gauge`, `activity-feed`                                                 |          |
| `all-widgets`         | All Widgets                       | every panel                                                                                        | advanced |

Sizes:

- `large`: `activity-feed`, `narrative-timeline`, `threat-map`, `pipeline-kanban`, `tactic-heatmap`
- `medium`: `entity-cooccurrence`
- `small`: `threat-gauge`, `threat-levels`, `tactic-frequency`, `narrative-categories`

Default = `whats-happening-now`. Icons: `activity`, `git-branch`, `globe`, `factory`.

Commit message: `feat(dashboard): rewrite activity presets as question-driven narratives`

---

### Task 12: Rewrite `alerts.workspace.ts`

**Narratives (from spec §4.3):**

| Key               | Name                        | Widgets                                                                             | Default  |
| ----------------- | --------------------------- | ----------------------------------------------------------------------------------- | -------- |
| `needs-attention` | What needs my attention?    | `alert-filters`, `alert-feed`, `alert-stats`, `alert-geographic`                    | ⭐       |
| `alerts-trending` | How are alerts trending?    | `alert-timeline`, `alert-stats`, `alert-geographic`, `alert-response`, `alert-feed` |          |
| `response-speed`  | How fast are we responding? | `alert-response`, `alert-stats`, `alert-feed`                                       |          |
| `all-widgets`     | All Widgets                 | every panel                                                                         | advanced |

Sizes: `alert-feed` large; `alert-filters` medium; `alert-timeline` medium; `alert-response` medium; `alert-geographic` medium; `alert-stats` small.

Default = `needs-attention`. Icons: `bell-ring`, `trending-up`, `timer`.

Commit message: `feat(dashboard): rewrite alerts presets as question-driven narratives`

---

### Task 13: Rewrite `shield.workspace.ts` with tier gating

**Files:**

- Modify: `apps/dashboard/src/features/shield/shield.workspace.ts`
- Modify: `apps/dashboard/src/features/shield/shield.page.tsx` (where `defaultPreset: 'control-panel'` lives today — line 16)
- Test: `apps/dashboard/src/features/shield/shield.workspace.test.ts` (new)

**Narratives (from spec §4.15):**

| Key                       | Name                             | Widgets                                                                                                         | Default  | Required Tier |
| ------------------------- | -------------------------------- | --------------------------------------------------------------------------------------------------------------- | -------- | ------------- |
| `is-shield-protecting-me` | Is Shield protecting me?         | `shield-status`, `shield-health`, `shield-insights`, `shield-platforms`, `shield-timeline`, `shield-narratives` | ⭐       | 1             |
| `threats-coming-through`  | What threats are coming through? | `shield-threats`, `shield-accounts`, `shield-narratives`, `shield-platforms`                                    |          | 1             |
| `data-picture`            | What's the data picture?         | `shield-status`, `shield-timeline`, `shield-platforms`, `shield-health`, `shield-insights`                      |          | 1             |
| `configure-and-control`   | Configure and control            | `shield-filters`, `shield-notifications`, `shield-network`, `shield-status`                                     |          | 2             |
| `all-widgets`             | All Widgets                      | tier-scoped                                                                                                     | advanced | 1             |

Sizes:

- `large`: `shield-threats`, `shield-timeline`, `shield-filters`, `shield-network`, `shield-narratives`
- `medium`: `shield-accounts`, `shield-notifications`
- `small`: `shield-status`, `shield-health`, `shield-insights`, `shield-platforms`

- [ ] **Step 1: Write the failing test** asserting all 5 presets exist, `is-shield-protecting-me` is default, `configure-and-control` has `requiredTier: 2`, and each builder adds the right panel IDs.

- [ ] **Step 2: Run, fail.**

- [ ] **Step 3: Rewrite the workspace file**. Default = `is-shield-protecting-me`. Icons: `shield-check`, `siren`, `bar-chart-3`, `settings-2`.

Then thread `currentTier` into the Shield page so the drawer can filter tier-locked presets. Edit `apps/dashboard/src/features/shield/shield.page.tsx`:

1. Import `SHIELD_DEFAULT_PRESET` from `shield.workspace`.
2. Import `useShieldRpc` from `./hooks/useShieldRpc`.
3. Inside the component body:
   ```ts
   const { data: settings } = useShieldRpc<{ tier: number }>('getSettings');
   const currentTier = settings?.tier ?? 1;
   ```
4. Replace `defaultPreset: 'control-panel'` with `defaultPreset: SHIELD_DEFAULT_PRESET`.
5. Add `currentTier={currentTier}` to the `<DockviewWorkspace />` render call.

- [ ] **Step 4: Run test, pass.**

- [ ] **Step 5: Commit.**

```bash
git add apps/dashboard/src/features/shield/shield.workspace.ts \
        apps/dashboard/src/features/shield/shield.workspace.test.ts \
        apps/dashboard/src/features/shield/shield.page.tsx
git commit -m "feat(dashboard): rewrite shield presets with tier-gated narratives"
```

---

### Task 14: Rewrite `radar.workspace.ts`

**Narratives (from spec §4.14):**

| Key               | Name                   | Widgets                                                                            | Default  |
| ----------------- | ---------------------- | ---------------------------------------------------------------------------------- | -------- |
| `whats-spiking`   | What's spiking?        | `radar-summary`, `radar-trends`, `radar-alerts`, `radar-watchlists`                | ⭐       |
| `network-healthy` | Is my network healthy? | `radar-network-health`, `radar-summary`, `radar-scan-status`, `radar-quarantine`   |          |
| `what-watching`   | What am I watching?    | `radar-watchlists`, `radar-trends`, `radar-alerts`                                 |          |
| `scan-status`     | Scan status            | `radar-scan-status`, `radar-summary`, `radar-network-health`, `radar-scan-history` |          |
| `all-widgets`     | All Widgets            | every panel                                                                        | advanced |

Sizes: `large` for `radar-trends`, `radar-quarantine`, `radar-scan-history`; `medium` for `radar-summary`, `radar-watchlists`, `radar-alerts`, `radar-network-health`; `small` for `radar-scan-status`.

Default = `whats-spiking`. Icons: `flame`, `heart-pulse`, `eye`, `play-circle`.

Commit message: `feat(dashboard): rewrite radar presets as question-driven narratives`

---

## Phase 5 — Remaining pages

### Task 15: Rewrite `accounts.workspace.ts` (list)

**Narratives (from spec §4.4):**

| Key                 | Name                          | Widgets                                                                     | Default  |
| ------------------- | ----------------------------- | --------------------------------------------------------------------------- | -------- |
| `browse-accounts`   | Browse accounts               | `account-filters`, `account-table`                                          | ⭐       |
| `risk-distribution` | What's the risk distribution? | `account-scatter-plot`, `score-heatmap`, `account-filters`, `account-table` |          |
| `all-widgets`       | All Widgets                   | every panel                                                                 | advanced |

Sizes: `large` for `account-table`, `account-scatter-plot`, `score-heatmap`; `medium` for `account-filters`.

Default = `browse-accounts`. Icons: `list`, `bar-chart-2`.

Commit message: `feat(dashboard): rewrite accounts list presets as question-driven narratives`

---

### Task 16: Rewrite `campaigns.workspace.ts` (list)

**Narratives (from spec §4.6):**

| Key                    | Name                           | Widgets                                                                 | Default  |
| ---------------------- | ------------------------------ | ----------------------------------------------------------------------- | -------- |
| `what-campaigns-exist` | What campaigns exist?          | `campaign-filters`, `campaign-list`                                     | ⭐       |
| `campaign-landscape`   | What's the campaign landscape? | `campaign-bubbles`, `campaign-list`, `campaign-deep-analysis`           |          |
| `tactics-dominate`     | What tactics dominate?         | `campaign-tactic-matrix`▶`campaign-coordination-radar`, `campaign-list` |          |
| `all-widgets`          | All Widgets                    | every panel                                                             | advanced |

Sizes: `large` for `campaign-list`, `campaign-bubbles`, `campaign-deep-analysis`; `medium` for `campaign-tactic-matrix`, `campaign-coordination-radar`, `campaign-filters`.

Default = `what-campaigns-exist`. Icons: `list`, `circle`, `crosshair`.

Commit message: `feat(dashboard): rewrite campaigns list presets as question-driven narratives`

---

### Task 17: Rewrite `entities.workspace.ts` (list)

**Narratives (from spec §4.8):**

Only one narrative + advanced because the page has 2 panels:

| Key               | Name            | Widgets                                    | Default  |
| ----------------- | --------------- | ------------------------------------------ | -------- |
| `browse-entities` | Browse entities | `entity-table` (60%), `entity-graph` (40%) | ⭐       |
| `all-widgets`     | All Widgets     | identical layout                           | advanced |

Sizes: `large` for both.

Default = `browse-entities`. Icon: `list`.

Commit message: `feat(dashboard): rewrite entities list presets as question-driven narrative`

---

### Task 18: Rewrite `audit.workspace.ts`

**Narratives (from spec §4.11):**

| Key                | Name                   | Widgets                                                        | Default  |
| ------------------ | ---------------------- | -------------------------------------------------------------- | -------- |
| `what-happened`    | What happened?         | `audit-log`, `audit-timeline`, `audit-actions`                 | ⭐       |
| `most-active`      | Who is most active?    | `audit-actors`, `audit-log`, `audit-actions`, `audit-timeline` |          |
| `actions-dominate` | What actions dominate? | `audit-actions`, `audit-timeline`, `audit-actors`, `audit-log` |          |
| `all-widgets`      | All Widgets            | every panel                                                    | advanced |

Sizes: `large` for `audit-log`; `medium` for `audit-timeline`, `audit-actions`, `audit-actors`.

Default = `what-happened`. Icons: `history`, `users`, `bar-chart-3`.

Commit message: `feat(dashboard): rewrite audit presets as question-driven narratives`

---

### Task 19: Rewrite `network.workspace.ts`

**Narratives (from spec §4.10):**

| Key                | Name                               | Widgets                                                        | Default  |
| ------------------ | ---------------------------------- | -------------------------------------------------------------- | -------- |
| `topology`         | What's the network topology?       | `network-graph`, `network-stats`, `network-legend`             | ⭐       |
| `most-connected`   | Who are the most connected actors? | `network-graph`, `network-top-edges`▶`network-neighborhood`    |          |
| `connection-paths` | How are these accounts connected?  | `network-graph`, `network-path-finder`, `network-neighborhood` |          |
| `network-evolved`  | How did the network evolve?        | `network-graph`, `network-time-slider`, `network-stats`        |          |
| `all-widgets`      | All Widgets                        | every panel                                                    | advanced |

Sizes: `large` for `network-graph`; `medium` for `network-neighborhood`, `network-top-edges`, `network-path-finder`, `network-time-slider`; `small` for `network-stats`, `network-legend`, `network-selection`.

Default = `topology`. Icons: `share-2`, `users`, `route`, `clock`.

Commit message: `feat(dashboard): rewrite network presets as question-driven narratives`

---

### Task 20: Rewrite `investigations-list.workspace.ts`

**Narratives (from spec §4.12):**

| Key                | Name                                   | Widgets                                       | Default  |
| ------------------ | -------------------------------------- | --------------------------------------------- | -------- |
| `needs-attention`  | What investigations need my attention? | `investigation-filters`, `investigation-list` | ⭐       |
| `backlog-overview` | What's the case backlog overview?      | `investigation-stats`, `investigation-list`   |          |
| `all-widgets`      | All Widgets                            | every panel                                   | advanced |

Sizes: `large` for `investigation-list`; `medium` for `investigation-filters`, `investigation-stats`.

Default = `needs-attention`. Icons: `inbox`, `bar-chart`.

Commit message: `feat(dashboard): rewrite investigations list presets as question-driven narratives`

---

### Task 21: Final type-check sweep

**Files:** all of `apps/dashboard/src/features/*.workspace.ts`

- [ ] **Step 1: Run full dashboard typecheck**

Run: `cd apps/dashboard && pnpm tsc --noEmit`
Expected: 0 errors. If any `Property 'size' is missing` errors remain, find the offending workspace file and add `size` to each entry in its `*_PANELS` array.

- [ ] **Step 2: Run full dashboard test suite**

Run: `cd apps/dashboard && pnpm test`
Expected: all tests pass, including all 16 new workspace tests.

- [ ] **Step 3: Manual smoke test**

Run: `cd apps/dashboard && pnpm dev`

In a browser, visit each Dockview page (`/`, `/activity`, `/alerts`, `/accounts`, `/accounts/<id>`, `/campaigns`, `/campaigns/<id>`, `/entities`, `/entities/<id>`, `/network`, `/audit`, `/investigations`, `/investigations/<id>`, `/radar`, `/shield`). For each:

1. Confirm the page loads with the new default narrative's panels.
2. Press ⌘B to open the catalog drawer; switch to the Presets tab.
3. Confirm presets appear under "Narratives" header, with "All Widgets" under "Advanced".
4. Click each narrative; confirm the layout matches the spec sketch.
5. On `/shield`, confirm the "Configure and control" preset is hidden for Tier 1 users and visible for Tier 2.

- [ ] **Step 4: If any visual issues found, fix the specific builder and re-test**

Document any inconsistencies as follow-up issues; do not block the PR on cosmetic adjustments that don't affect the panel set.

- [ ] **Step 5: Final commit**

If any fixes were needed in step 4:

```bash
git add -p
git commit -m "fix(dashboard): adjust narrative builder layout for <page>"
```

Otherwise no commit needed.

---

## Done

After Task 21:

- 16 workspace files have question-driven `PRESETS`, a sensible default narrative, an `all-widgets` advanced preset, and lucide icons.
- `PanelCatalogDrawer` renders presets in NARRATIVES / ADVANCED groups and filters by `requiredTier`.
- Shield's "Configure and control" narrative is hidden for Tier-1 users.
- Every `PanelDefinition` declares a `size`.
- `useLayoutProfiles` and `LayoutProfileSwitcher` are unchanged — user-saved layouts continue to load.
- Full dashboard typecheck and test suite pass.

Out of scope (deferred per spec):

- `workspace.workspace.ts` (universal page)
- Persona-based onboarding
- Backend-seeded per-tenant narratives
