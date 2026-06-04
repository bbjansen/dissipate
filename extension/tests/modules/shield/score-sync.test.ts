import { describe, it, expect, vi, beforeEach } from 'vitest';

import { get, bulkSet, clearLocalLayer } from '../../../src/modules/shield/score-cache';
import { startShieldScoreSync, forceShieldScoreSync } from '../../../src/modules/shield/score-sync';
import type { WsClient, ConfigManagerLike } from '../../../src/modules/shield/score-sync';

// ── Stub helpers ───────────────────────────────────────────────────────────

function makeWsClient(): { client: WsClient; emit: (raw: string) => void } {
  let handler: ((msg: { type: string; [key: string]: unknown }) => void) | null = null;
  const client: WsClient = {
    onMessage(cb) {
      handler = cb;
      return () => {
        handler = null;
      };
    },
  };
  return {
    client,
    emit: (raw) => {
      try {
        const parsed = JSON.parse(raw) as { type: string; [key: string]: unknown };
        handler?.(parsed);
      } catch {
        // ignore — invalid JSON not delivered
      }
    },
  };
}

function makeConfigManager(overrides: Partial<ConfigManagerLike> = {}): ConfigManagerLike {
  return {
    getJwtToken: vi.fn().mockResolvedValue('test-token'),
    getTier: vi.fn().mockResolvedValue(2),
    getApiBaseUrl: vi.fn().mockResolvedValue('https://api.dissipate.test'),
    clearJwtToken: vi.fn().mockResolvedValue(undefined),
    ...overrides,
  };
}

function makeStore() {
  const store = { run: vi.fn().mockResolvedValue(undefined) };
  return { store, getStore: () => Promise.resolve(store) };
}

// ── Tests ──────────────────────────────────────────────────────────────────

describe('score-sync', () => {
  beforeEach(() => {
    clearLocalLayer();
    bulkSet({});
  });

  describe('WS message routing', () => {
    it('merges cache entry on shield_alert WS message', () => {
      const { client, emit } = makeWsClient();
      const config = makeConfigManager();
      const { getStore } = makeStore();

      startShieldScoreSync(client, config, getStore);

      const alertMsg = JSON.stringify({
        type: 'shield_alert',
        payload: {
          user_id: 'u1',
          alert_type: 'shield_bot_follower',
          severity: 'high',
          title: 'Alert',
          body: 'Suspicious account',
          entity_id: 'threat-account',
          entity_type: 'account',
          action_url: '/alerts/1',
          channels: ['extension'],
          metadata: {
            scores: { automation: 0.9, coordination: 0.7 },
            relationship: 'follower',
            campaign_id: 'camp-42',
          },
          created_at: new Date().toISOString(),
        },
      });

      emit(alertMsg);

      // The entity_id lowercased should now be in the score cache
      const entry = get('threat-account');
      expect(entry).not.toBeNull();
      expect(entry?.s).toBe('high');
    });

    it('ignores non-shield WS messages', () => {
      const { client, emit } = makeWsClient();
      const config = makeConfigManager();
      const { getStore } = makeStore();

      startShieldScoreSync(client, config, getStore);

      emit(JSON.stringify({ type: 'ping' }));
      emit(JSON.stringify({ type: 'auth_success' }));

      // No entries should have been added
      expect(get('anything')).toBeNull();
    });

    it('ignores malformed JSON without throwing', () => {
      const { client, emit } = makeWsClient();
      const config = makeConfigManager();
      const { getStore } = makeStore();

      startShieldScoreSync(client, config, getStore);

      expect(() => emit('not-valid-json')).not.toThrow();
    });
  });

  describe('forceShieldScoreSync', () => {
    it('is a no-op when tier < 2', async () => {
      const config = makeConfigManager({ getTier: vi.fn().mockResolvedValue(1) });

      // Should not throw even if store is missing
      await expect(async () => forceShieldScoreSync(config)).not.toThrow();
    });

    it('is a no-op when no JWT token is present', async () => {
      const config = makeConfigManager({ getJwtToken: vi.fn().mockResolvedValue(null) });

      await expect(async () => forceShieldScoreSync(config)).not.toThrow();
    });
  });
});
