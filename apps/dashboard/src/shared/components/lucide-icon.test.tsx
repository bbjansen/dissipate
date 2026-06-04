import { describe, expect, it } from 'vitest';
import { render } from '@testing-library/react';
import { icons } from 'lucide-react';
import { LucideIcon } from './lucide-icon';

/**
 * Helper: returns the `iconNode` attribute (lucide tags the rendered svg with
 * `class="lucide lucide-<kebab-name>"`). We check the class list to confirm
 * the resolved component is the expected canonical icon and NOT the Square
 * fallback.
 */
function svgClass(container: HTMLElement): string {
  return container.querySelector('svg')?.getAttribute('class') ?? '';
}

describe('LucideIcon', () => {
  it('renders known lucide name as svg', () => {
    const { container } = render(<LucideIcon name="shield-alert" className="h-4 w-4" />);
    const svg = container.querySelector('svg');
    expect(svg).toBeTruthy();
    expect(svg?.getAttribute('class')).toContain('h-4 w-4');
  });

  it('renders fallback square for unknown name', () => {
    const { container } = render(<LucideIcon name="not-a-real-icon-name" />);
    const svg = container.querySelector('svg');
    expect(svg).toBeTruthy();
    expect(svgClass(container)).toContain('lucide-square');
  });

  describe('deprecated kebab-name aliases', () => {
    const cases: ReadonlyArray<readonly [string, string]> = [
      ['bar-chart-3', 'lucide-chart-column'],
      ['bar-chart-2', 'lucide-chart-no-axes-column'],
      ['bar-chart', 'lucide-chart-bar'],
      ['grid', 'lucide-grid3x3'],
      ['alert-triangle', 'lucide-triangle-alert'],
      ['alert-octagon', 'lucide-octagon-alert'],
      ['pie-chart', 'lucide-chart-pie'],
      ['scatter-chart', 'lucide-chart-scatter'],
      ['check-square', 'lucide-square-check'],
      ['play-circle', 'lucide-circle-play'],
    ];

    for (const [input, expectedClass] of cases) {
      it(`resolves ${input} to a real svg (not the Square fallback)`, () => {
        const { container } = render(<LucideIcon name={input} />);
        const svg = container.querySelector('svg');
        expect(svg).toBeTruthy();
        const cls = svgClass(container);
        expect(cls).toContain(expectedClass);
        // Defence-in-depth: the deprecated name must not silently render Square.
        expect(cls).not.toMatch(/(^|\s)lucide-square(\s|$)/);
      });
    }
  });

  describe('prototype-chain guard', () => {
    it('renders Square fallback for __proto__ instead of crashing', () => {
      const { container } = render(<LucideIcon name="__proto__" />);
      const svg = container.querySelector('svg');
      expect(svg).toBeTruthy();
      expect(svgClass(container)).toContain('lucide-square');
    });

    it('renders Square fallback for toString instead of crashing', () => {
      const { container } = render(<LucideIcon name="toString" />);
      const svg = container.querySelector('svg');
      expect(svg).toBeTruthy();
      expect(svgClass(container)).toContain('lucide-square');
    });

    it('renders Square fallback for constructor instead of crashing', () => {
      const { container } = render(<LucideIcon name="constructor" />);
      const svg = container.querySelector('svg');
      expect(svg).toBeTruthy();
      expect(svgClass(container)).toContain('lucide-square');
    });

    it('does not pollute resolution when a prototype key happens to be present', () => {
      // Sanity check: confirm `hasOwnProperty` is NOT an own property of the
      // icons map, so our hasOwn guard is meaningful.
      expect(Object.hasOwn(icons, 'hasOwnProperty')).toBe(false);
      const { container } = render(<LucideIcon name="hasOwnProperty" />);
      expect(svgClass(container)).toContain('lucide-square');
    });
  });

  describe('prop forwarding', () => {
    it('forwards aria-label to the rendered svg', () => {
      const { container } = render(<LucideIcon name="shield-alert" aria-label="warning icon" />);
      const svg = container.querySelector('svg');
      expect(svg?.getAttribute('aria-label')).toBe('warning icon');
    });

    it('forwards arbitrary svg props (role, data-*, onClick handlers)', () => {
      let clicks = 0;
      const { container } = render(
        <LucideIcon
          name="shield-alert"
          role="img"
          data-testid="lucide-shield"
          onClick={() => {
            clicks += 1;
          }}
        />
      );
      const svg = container.querySelector('svg');
      expect(svg?.getAttribute('role')).toBe('img');
      expect(svg?.getAttribute('data-testid')).toBe('lucide-shield');
      svg?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      expect(clicks).toBe(1);
    });

    it('honours the default strokeWidth of 1.5 unless overridden', () => {
      const { container: defaultContainer } = render(<LucideIcon name="shield-alert" />);
      expect(defaultContainer.querySelector('svg')?.getAttribute('stroke-width')).toBe('1.5');

      const { container: overriddenContainer } = render(
        <LucideIcon name="shield-alert" strokeWidth={3} />
      );
      expect(overriddenContainer.querySelector('svg')?.getAttribute('stroke-width')).toBe('3');
    });
  });
});
