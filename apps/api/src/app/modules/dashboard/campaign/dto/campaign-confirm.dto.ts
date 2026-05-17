// apps/api/src/app/modules/dashboard/campaign/dto/campaign-confirm.dto.ts
import { IsArray, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';
export class CampaignConfirmDto {
  @IsString() @MinLength(10) @MaxLength(2000) review_notes: string = '';
  @IsOptional() @IsArray() @IsString({ each: true }) supporting_evidence_ids?: string[];
}
