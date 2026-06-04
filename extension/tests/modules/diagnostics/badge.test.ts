import { describe, it, expect, vi, beforeEach } from 'vitest';

import {
  buildBadgeState,
  formatBadgeText,
  applyBadgeState,
  updateBadge,
} from '../../../src/modules/diagnostics/badge';

// chrome.action is not set up in the global chrome stub (setup.ts only
// includes storage, runtime, alarms). We extend the stub here.
beforeEach(() => {
  const chromeMock = globalThis.chrome as Record<string, unknown>;
  chromeMock['action'] = {
    setBadgeText: vi.fn(),
    setBadgeBackgroundColor: vi.fn(),
  };
});

describe('buildBadgeState', () => {
  it('returns count=0 with default colour when count is 0', () => {
    const state = buildBadgeState(0);
    expect(state.count).toBe(0);
    expect(state.color).toBe('#f59e0b');
  });

  it('returns the raw count and alert colour for positive counts', () => {
    const state = buildBadgeState(5);
    expect(state.count).toBe(5);
    expect(state.color).toBe('#f59e0b');
  });

  it('handles large counts correctly', () => {
    const state = buildBadgeState(200);
    expect(state.count).toBe(200);
  });
});

describe('formatBadgeText', () => {
  it('returns empty string for count=0', () => {
    expect(formatBadgeText(0)).toBe('');
  });

  it('returns empty string for negative count', () => {
    expect(formatBadgeText(-1)).toBe('');
  });

  it('returns string representation for counts 1-99', () => {
    expect(formatBadgeText(1)).toBe('1');
    expect(formatBadgeText(99)).toBe('99');
  });

  it('returns "99+" for counts above 99', () => {
    expect(formatBadgeText(100)).toBe('99+');
    expect(formatBadgeText(999)).toBe('99+');
  });
});

describe('applyBadgeState', () => {
  it('clears the badge when count is 0', () => {
    const setBadgeText = vi.fn();
    const setBadgeBackgroundColor = vi.fn();
    (globalThis.chrome as Record<string, unknown>)['action'] = {
      setBadgeText,
      setBadgeBackgroundColor,
    };

    applyBadgeState({ count: 0, color: '#f59e0b' });

    expect(setBadgeText).toHaveBeenCalledWith({ text: '' });
    // Background colour should NOT be set when badge is cleared
    expect(setBadgeBackgroundColor).not.toHaveBeenCalled();
  });

  it('sets badge text and background colour for a positive count', () => {
    const setBadgeText = vi.fn();
    const setBadgeBackgroundColor = vi.fn();
    (globalThis.chrome as Record<string, unknown>)['action'] = {
      setBadgeText,
      setBadgeBackgroundColor,
    };

    applyBadgeState({ count: 7, color: '#ff0000' });

    expect(setBadgeText).toHaveBeenCalledWith({ text: '7' });
    expect(setBadgeBackgroundColor).toHaveBeenCalledWith({ color: '#ff0000' });
  });

  it('does not throw when chrome.action throws', () => {
    (globalThis.chrome as Record<string, unknown>)['action'] = {
      setBadgeText: () => {
        throw new Error('API unavailable');
      },
      setBadgeBackgroundColor: vi.fn(),
    };

    expect(() => applyBadgeState({ count: 1, color: '#f59e0b' })).not.toThrow();
  });

  it('does not throw when chrome.action is absent', () => {
    delete (globalThis.chrome as Record<string, unknown>)['action'];
    expect(() => applyBadgeState({ count: 1, color: '#f59e0b' })).not.toThrow();
  });
});

describe('updateBadge', () => {
  it('clears the badge for count 0', () => {
    const setBadgeText = vi.fn();
    const setBadgeBackgroundColor = vi.fn();
    (globalThis.chrome as Record<string, unknown>)['action'] = {
      setBadgeText,
      setBadgeBackgroundColor,
    };

    updateBadge(0);
    expect(setBadgeText).toHaveBeenCalledWith({ text: '' });
    expect(setBadgeBackgroundColor).not.toHaveBeenCalled();
  });

  it('shows "99+" for counts above 99', () => {
    const setBadgeText = vi.fn();
    const setBadgeBackgroundColor = vi.fn();
    (globalThis.chrome as Record<string, unknown>)['action'] = {
      setBadgeText,
      setBadgeBackgroundColor,
    };

    updateBadge(150);
    expect(setBadgeText).toHaveBeenCalledWith({ text: '99+' });
    expect(setBadgeBackgroundColor).toHaveBeenCalled();
  });
});
