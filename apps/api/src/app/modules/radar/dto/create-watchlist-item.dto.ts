import { IsString, IsOptional, IsBoolean, IsNumber, IsIn } from 'class-validator';

export class CreateWatchlistItemDto {
  @IsString()
  @IsIn(['hashtag', 'keyword', 'account'])
  item_type: string;

  @IsString()
  item_value: string;

  @IsOptional()
  @IsString()
  label?: string;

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
