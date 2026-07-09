import { describe, expect, it } from 'vitest';
import { WORKSPACE_PANELS, WORKSPACE_PRESETS } from './workspace.workspace';
import { allPanelComponents } from '@/shared/workspace/panel-registry';

describe('workspace.workspace', () => {
  it('WORKSPACE_PANELS has unique panel ids (no duplicates after dedupe)', () => {
    const ids = WORKSPACE_PANELS.map((p) => p.id);
    const unique = new Set(ids);
    expect(ids.length).toBe(unique.size);
  });

  it('every WORKSPACE_PANELS id resolves to a registered component', () => {
    const missing = WORKSPACE_PANELS.map((p) => p.id).filter(
      (id) => !Object.prototype.hasOwnProperty.call(allPanelComponents, id)
    );
    expect(missing).toEqual([]);
  });

  it('every WORKSPACE_PANELS entry declares a size', () => {
    for (const p of WORKSPACE_PANELS) {
      expect(['small', 'medium', 'large']).toContain(p.size);
    }
  });

  it('every WORKSPACE_PRESETS entry declares a group', () => {
    for (const p of WORKSPACE_PRESETS) {
      expect(['narrative', 'advanced']).toContain(p.group);
    }
  });

  it('every WORKSPACE_PRESETS entry uses a kebab-case lucide icon name (not SVG path data)', () => {
    for (const p of WORKSPACE_PRESETS) {
      // SVG path data starts with an absolute (M) or relative (m) moveto command.
      // Lucide kebab-case names never start with a capital letter and never begin with `m`/`M`
      // followed by digits or whitespace.
      expect(p.icon).not.toMatch(/^[Mm][\s\d]/);
      // Also enforce kebab-case shape: lowercase letters, digits, and dashes only.
      expect(p.icon).toMatch(/^[a-z][a-z0-9-]*$/);
    }
  });
});
