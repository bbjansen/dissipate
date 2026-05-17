// apps/api/src/app/modules/dashboard/campaign/dto/campaign-dispute.dto.ts
import { IsOptional, IsString, MaxLength, MinLength } from 'class-validator';
export class CampaignDisputeDto {
  @IsString() @MinLength(10) @MaxLength(2000) dispute_reason: string = '';
  @IsOptional() @IsString() dsar_case_id?: string;
}
