// apps/api/src/app/modules/dashboard/guardian/dto/guardian-escalate.dto.ts
import { IsString, IsUUID, MaxLength, MinLength } from 'class-validator';
export class GuardianEscalateDto {
  @IsUUID() campaign_id: string = '';
  @IsString() @MinLength(20) @MaxLength(2000) escalation_reason: string = '';
}
