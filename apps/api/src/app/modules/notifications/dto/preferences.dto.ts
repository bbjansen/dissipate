import { IsBoolean, IsIn, IsInt, IsObject, IsOptional, Max, Min } from 'class-validator';

export class UpdatePreferencesDto {
  @IsOptional()
  @IsObject()
  categories?: Record<string, { enabled: boolean; min_severity?: string }>;

  @IsOptional()
  @IsIn(['low', 'medium', 'high', 'critical'])
  severity_floor?: string;

  @IsOptional()
  @IsBoolean()
  digest_enabled?: boolean;

  @IsOptional()
  @IsInt()
  @Min(60)
  @Max(3600)
  digest_interval?: number;
}
