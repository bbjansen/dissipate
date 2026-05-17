// apps/api/src/app/modules/dashboard/campaign/dto/campaign-retract.dto.ts
import { IsOptional, IsString, IsUUID, MaxLength, MinLength } from 'class-validator';
export class CampaignRetractDto {
  @IsString() @MinLength(10) @MaxLength(2000) retraction_reason: string = '';
  @IsOptional() @IsUUID() superseded_by_campaign_id?: string;
  @IsOptional() @IsUUID() dsar_case_id?: string;
}
