import { describe, it, expect, vi, beforeEach } from 'vitest';
import { Logger } from '@nestjs/common';
import { ScorePushbackGateway } from '../../src/gateway/score-pushback.gateway';
import type { AuthHandshakeGuard } from '../../src/auth/auth-handshake.guard';
import type { FanOutEmitter } from '../../src/gateway/fan-out.emitter';
import type { GatewayConfig } from '../../src/config/gateway.config';
import type { ParsedAlertMessage } from '../../src/rabbitmq-consumer/alert-message.parser';
import type { Server, Socket } from 'socket.io';

function makeSocket(
  overrides: Partial<{ collectorId: string; connected: boolean; tier: string }> = {}
): Socket {
  const data: Record<string, string> = {};
  if (overrides.collectorId) data['collectorId'] = overrides.collectorId;
  if (overrides.tier) data['tier'] = overrides.tier;
  return {
    data,
    connected: overrides.connected ?? true,
    join: vi.fn().mockResolvedValue(undefined),
    disconnect: vi.fn(),
  } as unknown as Socket;
}

function makeServer(): Server {
  const emitFn = vi.fn();
  return {
    adapter: vi.fn(),
    to: vi.fn().mockReturnValue({ emit: emitFn }),
    _mockEmit: emitFn,
  } as unknown as Server & { _mockEmit: ReturnType<typeof vi.fn> };
}

const DEFAULT_CONFIG: GatewayConfig = {
  NODE_ENV: 'development',
  PORT: 3001,
  RABBITMQ_URL: 'amqp://localhost',
  REDIS_URL: 'redis://localhost:6379',
  DATABASE_URL: 'postgresql://localhost/test',
  CORS_ORIGINS: '*',
  LOG_LEVEL: 'info',
  API_KEY_CACHE_TTL_MS: 60_000,
  API_KEY_CACHE_MAX_SIZE: 10_000,
  SOCKET_PING_TIMEOUT_MS: 20_000,
  SOCKET_PING_INTERVAL_MS: 25_000,
};

describe('ScorePushbackGateway', () => {
  let gateway: ScorePushbackGateway;
  let mockAuthGuard: { handleConnection: ReturnType<typeof vi.fn> };
  let mockEmitter: { setServer: ReturnType<typeof vi.fn>; emit: ReturnType<typeof vi.fn> };
  let mockRedisAdapterFactory: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    vi.spyOn(Logger.prototype, 'log').mockImplementation(() => {});
    vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => {});
    vi.spyOn(Logger.prototype, 'error').mockImplementation(() => {});
    vi.spyOn(Logger.prototype, 'debug').mockImplementation(() => {});

    mockAuthGuard = { handleConnection: vi.fn().mockResolvedValue(undefined) };
    mockEmitter = { setServer: vi.fn(), emit: vi.fn() };
    mockRedisAdapterFactory = vi.fn().mockResolvedValue(vi.fn());

    gateway = new ScorePushbackGateway(
      mockAuthGuard as unknown as AuthHandshakeGuard,
      mockEmitter as unknown as FanOutEmitter,
      mockRedisAdapterFactory,
      DEFAULT_CONFIG
    );
  });

  describe('afterInit', () => {
    it('sets server on emitter and attaches Redis adapter', async () => {
      const server = makeServer();
      const mockAdapter = vi.fn();
      mockRedisAdapterFactory.mockResolvedValue(mockAdapter);

      await gateway.afterInit(server);

      expect(mockEmitter.setServer).toHaveBeenCalledWith(server);
      expect(mockRedisAdapterFactory).toHaveBeenCalledWith(DEFAULT_CONFIG.REDIS_URL);
      expect(server.adapter).toHaveBeenCalledWith(mockAdapter);
    });

    it('falls back to in-memory adapter when Redis connection fails', async () => {
      const server = makeServer();
      mockRedisAdapterFactory.mockRejectedValue(new Error('ECONNREFUSED'));

      await gateway.afterInit(server);

      expect(mockEmitter.setServer).toHaveBeenCalledWith(server);
      expect(server.adapter).not.toHaveBeenCalled();
    });

    it('sets server on emitter before attempting Redis (fan-out works even on Redis failure)', async () => {
      const server = makeServer();
      const callOrder: string[] = [];
      mockEmitter.setServer.mockImplementation(() => callOrder.push('setServer'));
      mockRedisAdapterFactory.mockImplementation(async () => {
        callOrder.push('redisFactory');
        throw new Error('Redis down');
      });

      await gateway.afterInit(server);

      expect(callOrder).toEqual(['setServer', 'redisFactory']);
    });
  });

  describe('handleConnection', () => {
    it('increments client count when auth guard succeeds', async () => {
      const client = makeSocket({ collectorId: 'c1', connected: true });

      await gateway.handleConnection(client);

      expect(mockAuthGuard.handleConnection).toHaveBeenCalledWith(client);
      expect(gateway.getConnectedClientCount()).toBe(1);
    });

    it('does not increment client count when guard disconnects the client', async () => {
      const client = makeSocket({ connected: false });

      await gateway.handleConnection(client);

      expect(gateway.getConnectedClientCount()).toBe(0);
    });

    it('tracks multiple concurrent connections', async () => {
      const c1 = makeSocket({ collectorId: 'c1', connected: true });
      const c2 = makeSocket({ collectorId: 'c2', connected: true });

      await gateway.handleConnection(c1);
      await gateway.handleConnection(c2);

      expect(gateway.getConnectedClientCount()).toBe(2);
    });
  });

  describe('handleDisconnect', () => {
    it('decrements client count for authenticated clients', async () => {
      const client = makeSocket({ collectorId: 'c1', connected: true });
      await gateway.handleConnection(client);
      expect(gateway.getConnectedClientCount()).toBe(1);

      gateway.handleDisconnect(client);

      expect(gateway.getConnectedClientCount()).toBe(0);
    });

    it('does not decrement below zero', () => {
      const client = makeSocket({ collectorId: 'c1' });

      gateway.handleDisconnect(client);

      expect(gateway.getConnectedClientCount()).toBe(0);
    });

    it('ignores disconnects from unauthenticated clients (no collectorId)', () => {
      const client = makeSocket();
      expect(gateway.getConnectedClientCount()).toBe(0);

      gateway.handleDisconnect(client);

      expect(gateway.getConnectedClientCount()).toBe(0);
    });
  });

  describe('handleCampaignSubscribe', () => {
    it('joins the campaign room when campaign_id is provided (internal tier)', () => {
      const client = makeSocket({ collectorId: 'c1', tier: 'internal' });

      const result = gateway.handleCampaignSubscribe(client, { campaign_id: 'camp-001' });

      expect(client.join).toHaveBeenCalledWith('campaign:camp-001');
      expect(result.ok).toBe(true);
    });

    it('joins the campaign room when collector tier >= 2', () => {
      const client = makeSocket({ collectorId: 'c1', tier: '2' });

      const result = gateway.handleCampaignSubscribe(client, { campaign_id: 'camp-002' });

      expect(client.join).toHaveBeenCalledWith('campaign:camp-002');
      expect(result.ok).toBe(true);
    });

    it('denies the subscribe when tier is below 2', () => {
      const client = makeSocket({ collectorId: 'c1', tier: '1' });

      const result = gateway.handleCampaignSubscribe(client, { campaign_id: 'camp-003' });

      expect(client.join).not.toHaveBeenCalled();
      expect(result.ok).toBe(false);
      expect(result.error).toMatch(/tier/i);
    });

    it('does not join when campaign_id is missing', () => {
      const client = makeSocket({ collectorId: 'c1', tier: 'internal' });

      gateway.handleCampaignSubscribe(client, { campaign_id: '' });

      expect(client.join).not.toHaveBeenCalled();
    });

    it('does not join when payload is null-ish', () => {
      const client = makeSocket({ collectorId: 'c1', tier: 'internal' });

      gateway.handleCampaignSubscribe(client, null as unknown as { campaign_id: string });

      expect(client.join).not.toHaveBeenCalled();
    });
  });

  describe('fanOut', () => {
    it('emits to the correct analyst room via fan-out emitter', () => {
      const message: ParsedAlertMessage = {
        collectorId: 'collector-abc',
        alertType: 'score_update',
        traceId: 'trace-123',
        dto: {
          event: 'score_update',
          entity_type: 'account',
          entity_id: 'entity-1',
          scores: { automation: 0.8, coordination: 0.3 },
          confidence: 0.9,
          model_version: 'v1.0',
          timestamp: '2026-05-18T00:00:00Z',
        },
      };

      gateway.fanOut(message);

      expect(mockEmitter.emit).toHaveBeenCalledWith(
        'analyst:collector-abc',
        'score_update',
        message.dto,
        'trace-123'
      );
    });
  });

  describe('emitCampaignStateReset', () => {
    it('emits campaign_state_reset to each campaign room', () => {
      const server = makeServer();
      gateway.server = server;

      gateway.emitCampaignStateReset(['camp-1', 'camp-2'], 'model_rollback', 'v2.1');

      expect(server.to).toHaveBeenCalledWith('campaign:camp-1');
      expect(server.to).toHaveBeenCalledWith('campaign:camp-2');
      expect(
        (server as unknown as { _mockEmit: ReturnType<typeof vi.fn> })._mockEmit
      ).toHaveBeenCalledWith('campaign_state_reset', {
        campaign_ids: ['camp-1', 'camp-2'],
        reason: 'model_rollback',
        model_version: 'v2.1',
      });
    });

    it('handles empty campaign list without error', () => {
      const server = makeServer();
      gateway.server = server;

      expect(() => gateway.emitCampaignStateReset([], 'test', 'v1')).not.toThrow();
      expect(server.to).not.toHaveBeenCalled();
    });
  });

  describe('getConnectedClientCount', () => {
    it('returns 0 initially', () => {
      expect(gateway.getConnectedClientCount()).toBe(0);
    });
  });
});
