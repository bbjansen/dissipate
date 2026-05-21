// apps/api/src/app/modules/dashboard/guardian/dto/guardian-retract.dto.ts
import { IsOptional, IsString, IsUUID, MaxLength, MinLength } from 'class-validator';

export class GuardianRetractDto {
  @IsUUID() campaign_id: string = '';
  @IsString() @MinLength(10) @MaxLength(1000) retract_reason: string = '';
  @IsString() @IsOptional() @MaxLength(2000) review_note: string = '';
}
