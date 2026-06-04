import { describe, it, expect, vi, beforeEach } from 'vitest';
import { Logger } from '@nestjs/common';
import { AuthHandshakeGuard } from '../../src/auth/auth-handshake.guard';
import type { ApiKeyResolver, CollectorMeta } from '../../src/auth/api-key.resolver';
import type { Socket } from 'socket.io';

// Minimal mock of a Socket.IO client socket
function makeSocket(
  overrides: Partial<{
    authToken: string | undefined;
    headerKey: string | undefined;
  }> = {}
): Socket {
  return {
    handshake: {
      auth: overrides.authToken !== undefined ? { token: overrides.authToken } : {},
      headers: overrides.headerKey !== undefined ? { 'x-api-key': overrides.headerKey } : {},
      address: '127.0.0.1',
    },
    data: {},
    disconnect: vi.fn(),
    join: vi.fn().mockResolvedValue(undefined),
    connected: true,
  } as unknown as Socket;
}

describe('AuthHandshakeGuard', () => {
  let resolver: { resolve: ReturnType<typeof vi.fn> };
  let guard: AuthHandshakeGuard;

  beforeEach(() => {
    resolver = { resolve: vi.fn() };
    // Suppress logger noise in tests
    vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => {});
    guard = new AuthHandshakeGuard(resolver as unknown as ApiKeyResolver);
  });

  it('joins room and populates client.data on valid API key in auth.token', async () => {
    const meta: CollectorMeta = { collectorId: 'collector-uuid-001', tier: 'standard' };
    resolver.resolve.mockResolvedValue(meta);

    const client = makeSocket({ authToken: 'valid-key' });
    await guard.handleConnection(client);

    expect(resolver.resolve).toHaveBeenCalledWith('valid-key');
    expect(client.join).toHaveBeenCalledWith('analyst:collector-uuid-001');
    expect(client.data['collectorId']).toBe('collector-uuid-001');
    expect(client.data['tier']).toBe('standard');
    expect(client.disconnect).not.toHaveBeenCalled();
  });

  it('falls back to x-api-key header when auth.token is absent', async () => {
    const meta: CollectorMeta = { collectorId: 'collector-uuid-002', tier: 'premium' };
    resolver.resolve.mockResolvedValue(meta);

    const client = makeSocket({ headerKey: 'header-api-key' });
    await guard.handleConnection(client);

    expect(resolver.resolve).toHaveBeenCalledWith('header-api-key');
    expect(client.join).toHaveBeenCalledWith('analyst:collector-uuid-002');
    expect(client.disconnect).not.toHaveBeenCalled();
  });

  it('disconnects when no API key is present at all', async () => {
    const client = makeSocket();
    await guard.handleConnection(client);

    expect(resolver.resolve).not.toHaveBeenCalled();
    expect(client.disconnect).toHaveBeenCalledWith(true);
    expect(client.join).not.toHaveBeenCalled();
  });

  it('disconnects when API key is invalid (resolver returns null)', async () => {
    resolver.resolve.mockResolvedValue(null);

    const client = makeSocket({ authToken: 'invalid-key' });
    await guard.handleConnection(client);

    expect(client.disconnect).toHaveBeenCalledWith(true);
    expect(client.join).not.toHaveBeenCalled();
  });

  it('disconnects when resolver throws (db error)', async () => {
    resolver.resolve.mockRejectedValue(new Error('db timeout'));

    const client = makeSocket({ authToken: 'any-key' });
    await guard.handleConnection(client);

    expect(client.disconnect).toHaveBeenCalledWith(true);
    expect(client.join).not.toHaveBeenCalled();
  });
});
