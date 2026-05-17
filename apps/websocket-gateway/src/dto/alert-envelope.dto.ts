import { IsEnum, IsString, IsUUID, IsISO8601 } from 'class-validator';

export type AlertType = 'score_update' | 'campaign_alert' | 'config_push' | 'model_update';
export type AlertSeverity = 'low' | 'medium' | 'high' | 'critical';

export class AlertEnvelopeDto {
  @IsEnum(['score_update', 'campaign_alert', 'config_push', 'model_update'])
  alert_type!: AlertType;

  @IsUUID()
  collector_id!: string;

  @IsEnum(['low', 'medium', 'high', 'critical'])
  severity!: AlertSeverity;

  // payload is validated contextually inside the parser based on alert_type
  payload!: unknown;

  @IsISO8601()
  published_at!: string;

  @IsString()
  trace_id!: string;
}
