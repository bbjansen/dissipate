import { Injectable, Logger } from '@nestjs/common';
import { MessagePattern, Payload, Ctx, RmqContext } from '@nestjs/microservices';
import { AlertMessageParser } from './alert-message.parser';
import { ScorePushbackGateway } from '../gateway/score-pushback.gateway';

@Injectable()
export class AlertConsumer {
  private readonly logger = new Logger(AlertConsumer.name);

  constructor(
    private readonly parser: AlertMessageParser,
    private readonly gateway: ScorePushbackGateway,
  ) {}

  @MessagePattern('q.alert.push')
  async handleAlertPush(
    @Payload() data: unknown,
    @Ctx() context: RmqContext,
  ): Promise<void> {
    const channel = context.getChannelRef();
    const originalMsg = context.getMessage();

    const rawMessage = Buffer.isBuffer(data)
      ? data.toString('utf-8')
      : typeof data === 'string'
      ? data
      : JSON.stringify(data);

    let parsed;
    try {
      parsed = this.parser.parse(rawMessage);
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      this.logger.warn({ event: 'parse_error', message, raw: rawMessage.slice(0, 500) });
      channel.nack(originalMsg, false, false); // NACK without requeue for malformed messages
      return;
    }

    try {
      this.gateway.fanOut(parsed);
      channel.ack(originalMsg);
      this.logger.debug({
        event: 'message_acked',
        alertType: parsed.alertType,
        collectorId: parsed.collectorId,
        traceId: parsed.traceId,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      this.logger.error({ event: 'fan_out_error', message, traceId: parsed.traceId });
      channel.nack(originalMsg, false, true); // NACK with requeue — RabbitMQ handles retries via x-max-delivery-count
    }
  }
}
