// apps/api/src/app/modules/dashboard/campaign/dto/campaign-list-query.dto.ts
import { IsEnum, IsISO8601, IsNumber, IsOptional, IsString, Max, Min } from 'class-validator';
import { Type } from 'class-transformer';
import { PaginatedQuery } from '../../../../../../../../libs/common/database/pagination.dto';

export class CampaignListQueryDto extends PaginatedQuery {
  @IsOptional() @IsString() status?: string;
  @IsOptional() @IsString() platform?: string;
  @IsOptional() @IsISO8601() created_after?: string;
  @IsOptional() @IsISO8601() created_before?: string;
  @IsOptional() @IsNumber() @Min(0) @Max(1) @Type(() => Number) min_confidence?: number;
  @IsOptional() @IsEnum(['confidence', 'created_at', 'updated_at']) sort_by?: string;
  @IsOptional() @IsEnum(['asc', 'desc']) sort_dir?: string;
}
