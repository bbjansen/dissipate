import { describe, it, expect, afterEach } from 'vitest';
import { SessionManager, type SessionProfile } from '../src/browser/session.js';
import { writeFileSync, mkdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';

const tmpDir = join(tmpdir(), 'dc-test-session');

function writeCookieFile(name: string, cookies: unknown[]): string {
  mkdirSync(tmpDir, { recursive: true });
  const path = join(tmpDir, `${name}.json`);
  writeFileSync(path, JSON.stringify(cookies), 'utf-8');
  return path;
}

afterEach(() => {
  rmSync(tmpDir, { recursive: true, force: true });
});

describe('SessionManager', () => {
  it('loads cookies', () => {
    const path = writeCookieFile('test', [
      {
        name: 'auth',
        value: 'abc',
        domain: '.x.com',
        path: '/',
        secure: true,
        httpOnly: true,
        sameSite: 'None',
      },
    ]);
    const cookies = new SessionManager().loadCookies(path);
    expect(cookies).toHaveLength(1);
    expect(cookies[0].name).toBe('auth');
  });

  it('throws on missing file', () => {
    expect(() => new SessionManager().loadCookies('/nonexistent')).toThrow();
  });

  it('throws on invalid JSON', () => {
    const path = writeCookieFile('bad', []);
    writeFileSync(path, 'not json');
    expect(() => new SessionManager().loadCookies(path)).toThrow();
  });

  it('validates cookie fields', () => {
    const path = writeCookieFile('bad', [{ name: 'x' }]);
    expect(() => new SessionManager().loadCookies(path)).toThrow(/value/);
  });

  it('rotates profiles round-robin', () => {
    const profiles: SessionProfile[] = [
      { name: 'a', cookies: '/a', stale: false },
      { name: 'b', cookies: '/b', stale: false },
      { name: 'c', cookies: '/c', stale: false },
    ];
    const m = new SessionManager();
    expect(m.nextProfile(profiles, -1)).toBe(0);
    expect(m.nextProfile(profiles, 0)).toBe(1);
    expect(m.nextProfile(profiles, 2)).toBe(0);
  });

  it('skips stale profiles', () => {
    const profiles: SessionProfile[] = [
      { name: 'a', cookies: '/a', stale: false },
      { name: 'b', cookies: '/b', stale: true },
      { name: 'c', cookies: '/c', stale: false },
    ];
    expect(new SessionManager().nextProfile(profiles, 0)).toBe(2);
  });

  it('returns -1 when all stale', () => {
    const profiles: SessionProfile[] = [
      { name: 'a', cookies: '/a', stale: true },
      { name: 'b', cookies: '/b', stale: true },
    ];
    expect(new SessionManager().nextProfile(profiles, -1)).toBe(-1);
  });
});
