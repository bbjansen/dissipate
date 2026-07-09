import { Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional, Max, Min, ValidateNested } from 'class-validator';
import { REPORT_TYPES, ReportType } from '../report-content.types';

/** Optional aggregation parameters for a generate request. */
export class GenerateReportParamsDto {
  /** Look-back window in days. */
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(365)
  days?: number;

  /** Max rows per ranked table (further clamped server-side). */
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number;
}

/** Body for `POST /v1/reports/generate`. */
export class GenerateReportDto {
  /** One of the supported server-generated report types. */
  @IsIn(REPORT_TYPES as unknown as string[])
  type: ReportType;

  @IsOptional()
  @ValidateNested()
  @Type(() => GenerateReportParamsDto)
  params?: GenerateReportParamsDto;
}
