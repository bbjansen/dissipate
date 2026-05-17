// apps/api/src/app/modules/dashboard/campaign/dto/campaign-list-query.dto.ts
import { IsEnum, IsInt, IsISO8601, IsNumber, IsOptional, IsString, Max, Min } from 'class-validator';
import { Type } from 'class-transformer';

export class CampaignListQueryDto {
  @IsOptional() @IsString() status?: string;
  @IsOptional() @IsString() platform?: string;
  @IsOptional() @IsISO8601() created_after?: string;
  @IsOptional() @IsISO8601() created_before?: string;
  @IsOptional() @IsNumber() @Min(0) @Max(1) @Type(() => Number) min_confidence?: number;
  @IsOptional() @IsInt() @Min(1) @Max(100) @Type(() => Number) page_size?: number;
  @IsOptional() @IsInt() @Min(1) @Type(() => Number) page?: number;
  @IsOptional() @IsEnum(['confidence', 'created_at', 'updated_at']) sort_by?: string;
  @IsOptional() @IsEnum(['asc', 'desc']) sort_dir?: string;
}
