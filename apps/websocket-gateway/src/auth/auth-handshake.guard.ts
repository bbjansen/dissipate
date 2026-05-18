import { Injectable, Logger } from '@nestjs/common';
import type { Socket } from 'socket.io';
import { ApiKeyResolver } from './api-key.resolver';

@Injectable()
export class AuthHandshakeGuard {
  private readonly logger = new Logger(AuthHandshakeGuard.name);

  constructor(private readonly resolver: ApiKeyResolver) {}

  async handleConnection(client: Socket): Promise<void> {
    const rawKey: string | undefined =
      (client.handshake.auth as Record<string, unknown>)?.['token'] as string | undefined ??
      client.handshake.headers['x-api-key'] as string | undefined;

    const ip = client.handshake.address;

    if (!rawKey) {
      this.logger.warn({ event: 'auth_failure', reason: 'key_missing', ip, timestamp: new Date().toISOString() });
      client.disconnect(true);
      return;
    }

    try {
      const meta = await this.resolver.resolve(rawKey);
      if (!meta) {
        this.logger.warn({ event: 'auth_failure', reason: 'key_not_found', ip, timestamp: new Date().toISOString() });
        client.disconnect(true);
        return;
      }

      client.data['collectorId'] = meta.collectorId;
      client.data['tier'] = meta.tier;
      await client.join(`analyst:${meta.collectorId}`);
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      this.logger.warn({ event: 'auth_failure', reason: 'resolver_error', ip, message, timestamp: new Date().toISOString() });
      client.disconnect(true);
    }
  }
}
