import { describe, it, expect } from 'vitest';
import { Deduplicator } from '../src/collector.js';

describe('Deduplicator', () => {
  it('returns true for new, false for seen', () => {
    const d = new Deduplicator();
    expect(d.isNew('a')).toBe(true);
    expect(d.isNew('a')).toBe(false);
    expect(d.size).toBe(1);
  });

  it('can be cleared', () => {
    const d = new Deduplicator();
    d.isNew('a');
    d.clear();
    expect(d.size).toBe(0);
    expect(d.isNew('a')).toBe(true);
  });
});
