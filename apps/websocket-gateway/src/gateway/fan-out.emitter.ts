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

  private static readonly SCORE_FLUSH_INTERVAL_MS = 100;
  private static readonly SCORE_FLUSH_BATCH_SIZE = 10;

  private scoreBuffer: Map<
    string,
    { scores: ScoreUpdatePayload['scores'][number][]; traceIds: string[] }
  > = new Map();
  private flushTimer: NodeJS.Timeout | null = null;

  setServer(server: Server): void {
    this.server = server;
  }

  emit(room: string, eventName: string, dto: EmittableDto, traceId: string): void {
    if (!this.server) {
      this.logger.warn({ event: 'server_not_ready', room, traceId });
      throw new Error('Socket.IO server not yet initialised');
    }

    if (eventName === 'score_update') {
      this.bufferScore(room, dto as ScorePushbackDto, traceId);
      return;
    }

    const start = Date.now();
    this.server.to(room).emit(eventName, dto);
    const latencyMs = Date.now() - start;
    this.logger.debug({
      event: 'fan_out',
      room,
      event_name: eventName,
      trace_id: traceId,
      latency_ms: latencyMs,
    });
  }

  private bufferScore(room: string, dto: ScorePushbackDto, traceId: string): void {
    const entry = this.scoreBuffer.get(room) ?? { scores: [], traceIds: [] };
    entry.scores.push({
      account_pseudonym: dto.entity_id,
      automation_score: dto.scores.automation,
      coordination_score: dto.scores.coordination,
      model_version: dto.model_version,
      updated_at: dto.timestamp,
    });
    entry.traceIds.push(traceId);
    this.scoreBuffer.set(room, entry);

    if (entry.scores.length >= FanOutEmitter.SCORE_FLUSH_BATCH_SIZE) {
      this.flushScores();
      return;
    }

    if (!this.flushTimer) {
      this.flushTimer = setTimeout(() => this.flushScores(), FanOutEmitter.SCORE_FLUSH_INTERVAL_MS);
    }
  }

  private flushScores(): void {
    if (this.flushTimer) {
      clearTimeout(this.flushTimer);
      this.flushTimer = null;
    }

    const start = Date.now();
    for (const [room, entry] of this.scoreBuffer) {
      const payload: ScoreUpdatePayload = {
        pushed_at: new Date().toISOString(),
        scores: entry.scores,
      };
      this.server.to(room).emit('scores:batch', payload);
      this.logger.debug({
        event: 'fan_out_batch',
        room,
        event_name: 'scores:batch',
        batch_size: entry.scores.length,
        trace_ids: entry.traceIds,
        latency_ms: Date.now() - start,
      });
    }
    this.scoreBuffer.clear();
  }
}
