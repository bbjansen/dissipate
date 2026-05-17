import { Allow, IsEnum, IsString, IsISO8601, Matches } from 'class-validator';

export type AlertType = 'score_update' | 'campaign_alert' | 'config_push' | 'model_update';
export type AlertSeverity = 'low' | 'medium' | 'high' | 'critical';

export class AlertEnvelopeDto {
  @IsEnum(['score_update', 'campaign_alert', 'config_push', 'model_update'])
  alert_type!: AlertType;

  @Matches(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i, {
    message: 'collector_id must be a UUID',
  })
  collector_id!: string;

  @IsEnum(['low', 'medium', 'high', 'critical'])
  severity!: AlertSeverity;

  // payload is validated contextually inside the parser based on alert_type
  @Allow()
  payload!: unknown;

  @IsISO8601()
  published_at!: string;

  @IsString()
  trace_id!: string;
}
