import { describe, it, expect } from 'vitest';

import {
  authoriseMessage,
  classifySender,
  validateApiBaseUrl,
  validateJwtToken,
} from '../src/modules/config/message-policy';

const OUR_ID = 'dissipate-test-extension-id';

function jwt(alg: string): string {
  const headerJson = JSON.stringify({ alg, typ: 'JWT' });
  const header = btoa(headerJson).replace(/=+$/u, '').replace(/\+/g, '-').replace(/\//g, '_');
  const body = btoa(JSON.stringify({ sub: 'x' })).replace(/=+$/u, '');
  const sig = 'A'.repeat(40);
  return `${header}.${body}.${sig}`;
}

describe('classifySender', () => {
  it('returns unknown when sender is missing', () => {
    expect(classifySender(undefined).classification).toBe('unknown');
  });

  it('flags a foreign extension id as external', () => {
    expect(
      classifySender({ id: 'other-extension' } as chrome.runtime.MessageSender).classification
    ).toBe('external');
  });

  it('flags a sender with a tab as content-script', () => {
    expect(
      classifySender({
        id: OUR_ID,
        tab: { id: 1 } as chrome.tabs.Tab,
      }).classification
    ).toBe('content-script');
  });

  it('flags an internal popup-like sender as internal', () => {
    expect(
      classifySender({
        id: OUR_ID,
        url: `chrome-extension://${OUR_ID}/popup.html`,
      }).classification
    ).toBe('internal');
  });

  it('flags a sender with non-extension URL scheme as external', () => {
    expect(
      classifySender({
        id: OUR_ID,
        url: 'https://x.com/foo',
      }).classification
    ).toBe('external');
  });
});

describe('authoriseMessage', () => {
  it('rejects SET_API_BASE_URL from content-script senders', () => {
    const decision = authoriseMessage('SET_API_BASE_URL', {
      id: OUR_ID,
      tab: { id: 1 } as chrome.tabs.Tab,
    });
    expect(decision.allowed).toBe(false);
  });

  it('accepts OBSERVATION_BATCH from content-script senders', () => {
    expect(
      authoriseMessage('OBSERVATION_BATCH', {
        id: OUR_ID,
        tab: { id: 1 } as chrome.tabs.Tab,
      }).allowed
    ).toBe(true);
  });

  it('accepts SET_JWT_TOKEN from an internal sender', () => {
    expect(
      authoriseMessage('SET_JWT_TOKEN', {
        id: OUR_ID,
        url: `chrome-extension://${OUR_ID}/popup.html`,
      }).allowed
    ).toBe(true);
  });

  it('accepts RPC from a dashboard content-script (localhost)', () => {
    expect(
      authoriseMessage('RPC', {
        id: OUR_ID,
        tab: { id: 1, url: 'http://localhost:3000/shield' } as chrome.tabs.Tab,
      }).allowed
    ).toBe(true);
  });

  it('accepts RPC from a dissipate.com content-script', () => {
    expect(
      authoriseMessage('RPC', {
        id: OUR_ID,
        tab: { id: 1, url: 'https://app.dissipate.com/shield' } as chrome.tabs.Tab,
      }).allowed
    ).toBe(true);
  });

  it('rejects RPC from a non-dashboard content-script (x.com)', () => {
    expect(
      authoriseMessage('RPC', {
        id: OUR_ID,
        tab: { id: 1, url: 'https://x.com/home' } as chrome.tabs.Tab,
      }).allowed
    ).toBe(false);
  });

  it('rejects RPC when the sender tab URL is unavailable', () => {
    expect(
      authoriseMessage('RPC', {
        id: OUR_ID,
        tab: { id: 1 } as chrome.tabs.Tab,
      }).allowed
    ).toBe(false);
  });

  it('accepts RPC from an internal extension page', () => {
    expect(
      authoriseMessage('RPC', {
        id: OUR_ID,
        url: `chrome-extension://${OUR_ID}/popup.html`,
      }).allowed
    ).toBe(true);
  });
});

describe('validateApiBaseUrl', () => {
  it('accepts canonical https origin', () => {
    expect(validateApiBaseUrl('https://api.dissipate.app')).toMatchObject({
      ok: true,
      normalised: 'https://api.dissipate.app',
    });
  });

  it('strips trailing slash but rejects paths', () => {
    expect(validateApiBaseUrl('https://api.dissipate.app/')).toMatchObject({
      ok: true,
      normalised: 'https://api.dissipate.app',
    });
    expect(validateApiBaseUrl('https://api.dissipate.app/v2')).toMatchObject({ ok: false });
  });

  it('accepts localhost over http', () => {
    expect(validateApiBaseUrl('http://localhost:8080')).toMatchObject({
      ok: true,
      normalised: 'http://localhost:8080',
    });
  });

  it('rejects http to non-localhost', () => {
    expect(validateApiBaseUrl('http://api.dissipate.app')).toMatchObject({ ok: false });
  });

  it('rejects unknown hosts', () => {
    expect(validateApiBaseUrl('https://evil.example.com')).toMatchObject({ ok: false });
  });

  it('rejects credentials in URL', () => {
    expect(validateApiBaseUrl('https://user:pass@api.dissipate.app')).toMatchObject({ ok: false });
  });

  it('rejects garbage input', () => {
    expect(validateApiBaseUrl('javascript:alert(1)')).toMatchObject({ ok: false });
    expect(validateApiBaseUrl('')).toMatchObject({ ok: false });
    expect(validateApiBaseUrl(null)).toMatchObject({ ok: false });
    expect(validateApiBaseUrl(42)).toMatchObject({ ok: false });
  });

  it('rejects oversized URLs', () => {
    const huge = `https://api.dissipate.app${'/x'.repeat(300)}`;
    expect(validateApiBaseUrl(huge)).toMatchObject({ ok: false });
  });
});

describe('validateJwtToken', () => {
  it('accepts a valid RS256 JWT', () => {
    expect(validateJwtToken(jwt('RS256'))).toMatchObject({ ok: true, alg: 'RS256' });
  });

  it('rejects HS256', () => {
    expect(validateJwtToken(jwt('HS256'))).toMatchObject({ ok: false });
  });

  it('rejects "none" algorithm', () => {
    expect(validateJwtToken(jwt('none'))).toMatchObject({ ok: false });
  });

  it('rejects malformed tokens', () => {
    expect(validateJwtToken('aaa.bbb')).toMatchObject({ ok: false });
    expect(validateJwtToken('not-a-token')).toMatchObject({ ok: false });
  });

  it('rejects non-string tokens', () => {
    expect(validateJwtToken(undefined)).toMatchObject({ ok: false });
    expect(validateJwtToken(42)).toMatchObject({ ok: false });
    expect(validateJwtToken({ token: 'x' })).toMatchObject({ ok: false });
  });

  it('rejects tokens longer than 4096 chars', () => {
    const header = btoa(JSON.stringify({ alg: 'RS256', typ: 'JWT' })).replace(/=+$/u, '');
    const body = btoa(JSON.stringify({ x: 'y' })).replace(/=+$/u, '');
    const sig = 'A'.repeat(5000);
    expect(validateJwtToken(`${header}.${body}.${sig}`)).toMatchObject({ ok: false });
  });

  it('rejects a token whose header is not JSON', () => {
    const badHeader = btoa('not-json').replace(/=+$/u, '');
    const body = btoa(JSON.stringify({ x: 'y' })).replace(/=+$/u, '');
    expect(validateJwtToken(`${badHeader}.${body}.sig`)).toMatchObject({ ok: false });
  });
});
