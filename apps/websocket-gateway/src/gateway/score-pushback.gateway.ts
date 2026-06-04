import {
  WebSocketGateway,
  WebSocketServer,
  OnGatewayConnection,
  OnGatewayDisconnect,
  OnGatewayInit,
  SubscribeMessage,
  MessageBody,
  ConnectedSocket,
} from '@nestjs/websockets';
import { Inject, Logger } from '@nestjs/common';
import type { Server, Socket } from 'socket.io';
import type { createAdapter } from '@socket.io/redis-adapter';
import { AuthHandshakeGuard } from '../auth/auth-handshake.guard';
import { FanOutEmitter } from './fan-out.emitter';
import type { ParsedAlertMessage } from '../rabbitmq-consumer/alert-message.parser';
import { REDIS_ADAPTER_FACTORY } from '../redis-adapter/redis-adapter.module';
import { GatewayConfig } from '../config/gateway.config';

@WebSocketGateway({
  transports: ['websocket'],
  pingTimeout: Number(process.env['SOCKET_PING_TIMEOUT_MS']) || 20_000,
  pingInterval: Number(process.env['SOCKET_PING_INTERVAL_MS']) || 25_000,
})
export class ScorePushbackGateway
  implements OnGatewayInit, OnGatewayConnection, OnGatewayDisconnect
{
  private readonly logger = new Logger(ScorePushbackGateway.name);
  private connectedClients = 0;

  @WebSocketServer()
  server!: Server;

  constructor(
    private readonly authGuard: AuthHandshakeGuard,
    private readonly emitter: FanOutEmitter,
    @Inject(REDIS_ADAPTER_FACTORY)
    private readonly redisAdapterFactory: (
      redisUrl: string
    ) => Promise<ReturnType<typeof createAdapter>>,
    @Inject('GATEWAY_CONFIG')
    private readonly config: GatewayConfig
  ) {}

  // afterInit fires after app.listen() resolves; this.server is fully initialised here.
  // Redis adapter is registered here per spec requirement — NOT in the module constructor.
  async afterInit(server: Server): Promise<void> {
    // Always set the server reference first so fan-out works even if Redis adapter setup fails.
    this.emitter.setServer(server);

    try {
      // Attach Redis adapter so fan-out is cross-pod from the first message.
      const adapter = await this.redisAdapterFactory(this.config.REDIS_URL);
      server.adapter(adapter);
      this.logger.log({
        event: 'gateway_init',
        message: 'ScorePushbackGateway initialised with Redis adapter',
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      this.logger.error({ event: 'redis_adapter_init_failed', message });
      // Fall back to in-memory adapter — single pod mode, no cross-pod fan-out
      this.logger.warn({
        event: 'gateway_init',
        message: 'ScorePushbackGateway initialised WITHOUT Redis adapter (single-pod mode)',
      });
    }
  }

  async handleConnection(client: Socket): Promise<void> {
    await this.authGuard.handleConnection(client);
    // If disconnect was called by guard, client.connected will be false — no room was joined
    if (client.connected) {
      this.connectedClients += 1;
      this.logger.debug({
        event: 'client_connected',
        collectorId: client.data['collectorId'],
        total: this.connectedClients,
      });
    }
  }

  handleDisconnect(client: Socket): void {
    if (client.data['collectorId']) {
      this.connectedClients = Math.max(0, this.connectedClients - 1);
      this.logger.debug({
        event: 'client_disconnected',
        collectorId: client.data['collectorId'],
        total: this.connectedClients,
      });
    }
  }

  // Accept subscribe events from clients (reserved for future channel filtering; currently a no-op)
  @SubscribeMessage('subscribe')
  handleSubscribe(@MessageBody() _data: unknown): void {
    // No-op: all events for the room are delivered regardless of subscription declarations
  }

  @SubscribeMessage('subscribe_campaign')
  handleCampaignSubscribe(
    @ConnectedSocket() client: Socket,
    @MessageBody() payload: { campaign_id: string }
  ): { ok: boolean; error?: string } {
    if (!payload?.campaign_id) {
      return { ok: false, error: 'campaign_id is required' };
    }

    const tier = client.data['tier'] as string | undefined;
    const collectorId = client.data['collectorId'] as string | undefined;

    // Internal dashboard connections always have access
    if (tier === 'internal') {
      void client.join(`campaign:${payload.campaign_id}`);
      return { ok: true };
    }

    // Campaign rooms require tier 2+ (numeric tiers) or an explicit campaign association
    const tierNum = Number(tier);
    if (isNaN(tierNum) || tierNum < 2) {
      this.logger.warn({
        event: 'campaign_subscribe_denied',
        reason: 'insufficient_tier',
        collectorId,
        tier,
        campaignId: payload.campaign_id,
      });
      return { ok: false, error: 'campaign access requires tier 2 or higher' };
    }

    void client.join(`campaign:${payload.campaign_id}`);
    this.logger.debug({
      event: 'campaign_subscribed',
      collectorId,
      campaignId: payload.campaign_id,
    });
    return { ok: true };
  }

  fanOut(message: ParsedAlertMessage): void {
    const room = `analyst:${message.collectorId}`;
    this.emitter.emit(room, message.alertType, message.dto, message.traceId);
  }

  emitCampaignStateReset(campaignIds: string[], reason: string, modelVersion: string): void {
    for (const id of campaignIds) {
      this.server.to(`campaign:${id}`).emit('campaign_state_reset', {
        campaign_ids: campaignIds,
        reason,
        model_version: modelVersion,
      });
    }
    this.logger.log({ event: 'campaign_state_reset', campaignIds, reason, modelVersion });
  }

  getConnectedClientCount(): number {
    return this.connectedClients;
  }
}
