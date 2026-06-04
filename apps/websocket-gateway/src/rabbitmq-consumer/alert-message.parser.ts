import { Injectable } from '@nestjs/common';
import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { AlertEnvelopeDto, AlertType } from '../dto/alert-envelope.dto';
import type { ScorePushbackDto } from '../dto/score-pushback.dto';
import type { CampaignAlertDto } from '../dto/campaign-alert.dto';
import type { ConfigPushDto } from '../dto/config-push.dto';
import type { ModelUpdateDto } from '../dto/model-update.dto';

export interface ParsedAlertMessage {
  collectorId: string;
  alertType: AlertType;
  traceId: string;
  dto: ScorePushbackDto | CampaignAlertDto | ConfigPushDto | ModelUpdateDto;
}

@Injectable()
export class AlertMessageParser {
  parse(rawMessage: string): ParsedAlertMessage {
    let parsed: unknown;
    try {
      parsed = JSON.parse(rawMessage);
    } catch {
      throw new Error(`AlertMessageParser: failed to parse JSON — ${rawMessage.slice(0, 200)}`);
    }

    const envelope = plainToInstance(AlertEnvelopeDto, parsed);
    const errors = validateSync(envelope, { whitelist: true });
    if (errors.length > 0) {
      const msg = errors.map((e) => Object.values(e.constraints ?? {}).join(', ')).join('; ');
      throw new Error(`AlertMessageParser: envelope validation failed — ${msg}`);
    }

    const dto = this.buildDto(envelope.alert_type, envelope.payload);

    return {
      collectorId: envelope.collector_id,
      alertType: envelope.alert_type,
      traceId: envelope.trace_id,
      dto,
    };
  }

  private buildDto(
    alertType: AlertType,
    payload: unknown
  ): ScorePushbackDto | CampaignAlertDto | ConfigPushDto | ModelUpdateDto {
    if (typeof payload !== 'object' || payload === null) {
      throw new Error(`AlertMessageParser: payload is not an object for alert_type=${alertType}`);
    }

    switch (alertType) {
      case 'score_update': {
        const p = payload as Record<string, unknown>;
        this.assertString(p, 'entity_type', alertType);
        this.assertString(p, 'entity_id', alertType);
        this.assertObject(p, 'scores', alertType);
        this.assertString(p, 'model_version', alertType);
        this.assertString(p, 'timestamp', alertType);
        const scores = p['scores'] as Record<string, unknown>;
        this.assertNumber(scores, 'automation', alertType);
        this.assertNumber(scores, 'coordination', alertType);
        return {
          event: 'score_update',
          entity_type: p['entity_type'] as 'account' | 'observation',
          entity_id: p['entity_id'] as string,
          scores: {
            automation: scores['automation'] as number,
            coordination: scores['coordination'] as number,
          },
          confidence: typeof p['confidence'] === 'number' ? p['confidence'] : 0,
          model_version: p['model_version'] as string,
          timestamp: p['timestamp'] as string,
        };
      }

      case 'campaign_alert': {
        const p = payload as Record<string, unknown>;
        this.assertString(p, 'campaign_id', alertType);
        this.assertString(p, 'name', alertType);
        this.assertString(p, 'status', alertType);
        this.assertString(p, 'timestamp', alertType);
        return {
          event: 'campaign_alert',
          campaign_id: p['campaign_id'] as string,
          name: p['name'] as string,
          status: p['status'] as CampaignAlertDto['status'],
          confidence: typeof p['confidence'] === 'number' ? p['confidence'] : 0,
          account_count: typeof p['account_count'] === 'number' ? p['account_count'] : 0,
          observation_count:
            typeof p['observation_count'] === 'number' ? p['observation_count'] : 0,
          platforms: Array.isArray(p['platforms']) ? (p['platforms'] as string[]) : [],
          narrative_domain:
            typeof p['narrative_domain'] === 'string' ? p['narrative_domain'] : undefined,
          timestamp: p['timestamp'] as string,
        };
      }

      case 'config_push': {
        const p = payload as Record<string, unknown>;
        this.assertString(p, 'platform', alertType);
        this.assertObject(p, 'selectors', alertType);
        return {
          event: 'config_push',
          config_type: 'selectors',
          platform: p['platform'] as string,
          version: typeof p['version'] === 'number' ? p['version'] : 0,
          selectors: p['selectors'] as ConfigPushDto['selectors'],
          effective_from:
            typeof p['effective_from'] === 'string'
              ? p['effective_from']
              : new Date().toISOString(),
          changelog: typeof p['changelog'] === 'string' ? p['changelog'] : '',
        };
      }

      case 'model_update': {
        const p = payload as Record<string, unknown>;
        this.assertString(p, 'model_type', alertType);
        this.assertString(p, 'version', alertType);
        this.assertString(p, 'download_url', alertType);
        this.assertString(p, 'checksum_sha256', alertType);
        return {
          event: 'model_update',
          model_type: p['model_type'] as ModelUpdateDto['model_type'],
          version: p['version'] as string,
          download_url: p['download_url'] as string,
          checksum_sha256: p['checksum_sha256'] as string,
          size_bytes: typeof p['size_bytes'] === 'number' ? p['size_bytes'] : 0,
          changelog: typeof p['changelog'] === 'string' ? p['changelog'] : '',
          mandatory: typeof p['mandatory'] === 'boolean' ? p['mandatory'] : false,
          expires_at: typeof p['expires_at'] === 'string' ? p['expires_at'] : undefined,
        };
      }
    }
  }

  private assertString(obj: Record<string, unknown>, key: string, context: string): void {
    if (typeof obj[key] !== 'string' || (obj[key] as string).length === 0) {
      throw new Error(
        `AlertMessageParser: missing or invalid field '${key}' in ${context} payload`
      );
    }
  }

  private assertNumber(obj: Record<string, unknown>, key: string, context: string): void {
    if (typeof obj[key] !== 'number') {
      throw new Error(
        `AlertMessageParser: missing or invalid numeric field '${key}' in ${context} payload`
      );
    }
  }

  private assertObject(obj: Record<string, unknown>, key: string, context: string): void {
    if (typeof obj[key] !== 'object' || obj[key] === null) {
      throw new Error(
        `AlertMessageParser: missing or invalid object field '${key}' in ${context} payload`
      );
    }
  }
}
