import { IsInt, IsOptional, IsString, Min } from 'class-validator';
import { Type } from 'class-transformer';

/**
 * Query params for GET /v1/alerts. Groups the pagination + filter params into a
 * single DTO (the global ValidationPipe has `transform: true`, and `@Type`
 * coerces the numeric query strings). Defaults are applied in the controller /
 * repository so an omitted page/limit behaves as before.
 */
export class AlertsListQueryDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  limit?: number;

  @IsOptional()
  @IsString()
  severity?: string;

  @IsOptional()
  @IsString()
  type?: string;

  @IsOptional()
  @IsString()
  since?: string;
}
