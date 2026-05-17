import { describe, it, expect, beforeEach } from 'vitest';
import { ConfigManager } from '../src/background/config.manager';

// chrome stub is set up in tests/setup.ts

describe('ConfigManager', () => {
  let manager: ConfigManager;

  beforeEach(() => {
    manager = new ConfigManager();
  });

  it('defaults to tier 1 when no stored value', async () => {
    const tier = await manager.getTier();
    expect(tier).toBe(1);
  });

  it('persists tier selection', async () => {
    await manager.setTier(2);
    const tier = await manager.getTier();
    expect(tier).toBe(2);
  });

  it('rejects invalid tier values', async () => {
    await expect(manager.setTier(0 as never)).rejects.toThrow('Invalid tier');
    await expect(manager.setTier(4 as never)).rejects.toThrow('Invalid tier');
  });

  it('returns null for hmac key bytes when not yet set', async () => {
    const m2 = new ConfigManager(); // fresh instance, no prior set
    const bytes = await m2.getHmacKeyBytes();
    expect(bytes).toBeNull();
  });

  it('stores and retrieves hmac key bytes', async () => {
    const fakeBytes = new Uint8Array([1, 2, 3, 4]).buffer;
    await manager.setHmacKeyBytes(fakeBytes);
    const retrieved = await manager.getHmacKeyBytes();
    expect(retrieved).not.toBeNull();
    expect(new Uint8Array(retrieved!)[0]).toBe(1);
  });
});
