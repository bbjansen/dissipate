import { Injectable, Logger } from '@nestjs/common';
import type { Server } from 'socket.io';
import type { ScorePushbackDto, ScoreUpdatePayload } from '../dto/score-pushback.dto';
import type { CampaignAlertDto } from '../dto/campaign-alert.dto';
import type { ConfigPushDto } from '../dto/config-push.dto';
import type { ModelUpdateDto } from '../dto/model-update.dto';

export type EmittableDto = ScorePushbackDto | CampaignAlertDto | ConfigPushDto | ModelUpdateDto;

@Injectable()
export class FanOutEmitter {
  private readonly logger = new Logger(FanOutEmitter.name);
  private server!: Server;

  setServer(server: Server): void {
    this.server = server;
  }

  emit(room: string, eventName: string, dto: EmittableDto, traceId: string): void {
    if (!this.server) {
      this.logger.warn({ event: 'server_not_ready', room, traceId });
      throw new Error('Socket.IO server not yet initialised');
    }
    const start = Date.now();
    // score_update must be emitted using the canonical ScoreUpdatePayload shape (spec §7)
    const payload = eventName === 'score_update'
      ? this.toScoreUpdatePayload(dto as ScorePushbackDto)
      : dto;
    this.server.to(room).emit(eventName, payload);
    const latencyMs = Date.now() - start;
    this.logger.debug({
      event: 'fan_out',
      room,
      event_name: eventName,
      trace_id: traceId,
      latency_ms: latencyMs,
    });
  }

  // Maps the internal ScorePushbackDto (RabbitMQ-sourced) to the canonical
  // ScoreUpdatePayload shape that browser extension clients expect (spec §7).
  private toScoreUpdatePayload(dto: ScorePushbackDto): ScoreUpdatePayload {
    return {
      pushed_at: new Date().toISOString(),
      scores: [
        {
          account_pseudonym: dto.entity_id,
          automation_score: dto.scores.automation,
          coordination_score: dto.scores.coordination,
          model_version: dto.model_version,
          updated_at: dto.timestamp,
        },
      ],
    };
  }
}
