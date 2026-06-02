import { describe, it, expect, beforeEach } from 'vitest';
import { ConfigManager } from '../src/background/config.manager';
import { clearInstallationHmacKey } from '../src/shared/crypto/key-store';

// chrome stub is set up in tests/setup.ts

describe('ConfigManager', () => {
  let manager: ConfigManager;

  beforeEach(async () => {
    manager = new ConfigManager();
    await clearInstallationHmacKey();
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

  it('returns a non-extractable CryptoKey from getOrCreateHmacKey()', async () => {
    const key = await manager.getOrCreateHmacKey();
    expect(key).toBeInstanceOf(CryptoKey);
    expect(key.extractable).toBe(false);
    expect(key.algorithm.name).toBe('HMAC');
  });

  it('returns the same CryptoKey across calls (persisted to IDB)', async () => {
    const k1 = await manager.getOrCreateHmacKey();
    const k2 = await manager.getOrCreateHmacKey();
    // CryptoKey identity is not stable across IDB reads, but the key must
    // produce identical signatures.
    const probe = new TextEncoder().encode('probe');
    const s1 = new Uint8Array(await crypto.subtle.sign('HMAC', k1, probe));
    const s2 = new Uint8Array(await crypto.subtle.sign('HMAC', k2, probe));
    expect(Array.from(s1)).toEqual(Array.from(s2));
  });

  it('reports hasHmacKey() correctly before and after creation', async () => {
    expect(await manager.hasHmacKey()).toBe(false);
    await manager.getOrCreateHmacKey();
    expect(await manager.hasHmacKey()).toBe(true);
  });

  it('returns the default API base URL when none is stored', async () => {
    const url = await manager.getApiBaseUrl();
    // Dev default — production callers explicitly set api.dissipate.app via
    // the popup. The allowlist validator covers both.
    expect(url).toBe('http://localhost:3000');
  });

  it('accepts an allowlisted API base URL and normalises it', async () => {
    const result = await manager.setApiBaseUrl('https://api.dissipate.app/');
    expect(result).toBe('https://api.dissipate.app');
    expect(await manager.getApiBaseUrl()).toBe('https://api.dissipate.app');
  });

  it('accepts localhost over http for dev', async () => {
    const result = await manager.setApiBaseUrl('http://localhost:3000');
    expect(result).toBe('http://localhost:3000');
  });

  it('rejects API base URL pointing at an attacker host', async () => {
    await expect(manager.setApiBaseUrl('https://evil.example.com')).rejects.toThrow(
      /not on allowlist/,
    );
  });

  it('rejects API base URL with a path', async () => {
    await expect(manager.setApiBaseUrl('https://api.dissipate.app/v1')).rejects.toThrow(
      /must not include a path/,
    );
  });

  it('rejects API base URL with credentials', async () => {
    await expect(
      manager.setApiBaseUrl('https://user:pass@api.dissipate.app'),
    ).rejects.toThrow(/must not carry credentials/);
  });

  it('rejects non-string API base URL', async () => {
    await expect(manager.setApiBaseUrl(42 as never)).rejects.toThrow(/non-empty string/);
  });

  it('rejects JWT tokens that are not valid RS256', async () => {
    await expect(manager.setJwtToken('not-a-jwt')).rejects.toThrow();
    // HS256 token — header alg=HS256
    const hs256Header = btoa(JSON.stringify({ alg: 'HS256', typ: 'JWT' }))
      .replace(/=+$/u, '')
      .replace(/\+/g, '-')
      .replace(/\//g, '_');
    const body = btoa(JSON.stringify({ sub: 'a' })).replace(/=+$/u, '');
    const sig = 'AAAA';
    await expect(manager.setJwtToken(`${hs256Header}.${body}.${sig}`)).rejects.toThrow(
      /alg must be RS256/,
    );
  });

  it('accepts a syntactically valid RS256 JWT', async () => {
    const header = btoa(JSON.stringify({ alg: 'RS256', typ: 'JWT' }))
      .replace(/=+$/u, '')
      .replace(/\+/g, '-')
      .replace(/\//g, '_');
    const body = btoa(JSON.stringify({ sub: 'tester', exp: 9999999999 })).replace(/=+$/u, '');
    const sig = 'A'.repeat(40);
    const token = `${header}.${body}.${sig}`;
    await manager.setJwtToken(token);
    expect(await manager.getJwtToken()).toBe(token);
  });

  it('clearJwtToken removes a previously stored token', async () => {
    const header = btoa(JSON.stringify({ alg: 'RS256', typ: 'JWT' })).replace(/=+$/u, '');
    const body = btoa(JSON.stringify({ sub: 'tester' })).replace(/=+$/u, '');
    const sig = 'B'.repeat(40);
    await manager.setJwtToken(`${header}.${body}.${sig}`);
    await manager.clearJwtToken();
    expect(await manager.getJwtToken()).toBeNull();
  });
});
