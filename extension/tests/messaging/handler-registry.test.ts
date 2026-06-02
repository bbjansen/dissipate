import { describe, it, expect, vi } from 'vitest';
import { defineHandlers, mergeHandlers } from '../../src/messaging/handler-registry';

describe('handler-registry', () => {
  it('defineHandlers preserves the keys', () => {
    const h = defineHandlers({ FOO: async () => ({ ok: true }) });
    expect(Object.keys(h)).toEqual(['FOO']);
  });

  it('mergeHandlers throws on duplicate keys', () => {
    const a = defineHandlers({ FOO: async () => ({ ok: true }) });
    const b = defineHandlers({ FOO: async () => ({ ok: true }) });
    expect(() => mergeHandlers(a, b)).toThrow(/duplicate handler.*FOO/i);
  });

  it('mergeHandlers combines distinct keys', () => {
    const a = defineHandlers({ FOO: async () => ({ ok: 1 }) });
    const b = defineHandlers({ BAR: async () => ({ ok: 2 }) });
    const merged = mergeHandlers(a, b);
    expect(Object.keys(merged).sort()).toEqual(['BAR', 'FOO']);
  });
});
