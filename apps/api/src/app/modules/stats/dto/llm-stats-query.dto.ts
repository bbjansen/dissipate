import { IsIn, IsOptional } from 'class-validator';

export class LlmStatsQueryDto {
  @IsOptional()
  @IsIn(['24h', '7d', '30d'])
  period?: string;
}
