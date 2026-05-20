import { IsString, IsOptional, IsBoolean, IsNumber, IsIn } from 'class-validator';

export class UpdateWatchlistItemDto {
  @IsOptional()
  @IsString()
  label?: string;

  @IsOptional()
  @IsBoolean()
  enabled?: boolean;

  @IsOptional()
  @IsBoolean()
  track_sentiment?: boolean;

  @IsOptional()
  @IsNumber()
  volume_threshold?: number;

  @IsOptional()
  @IsString()
  @IsIn(['low', 'medium', 'high', 'critical'])
  min_severity?: string;
}
