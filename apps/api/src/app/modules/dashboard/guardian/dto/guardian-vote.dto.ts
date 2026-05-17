// apps/api/src/app/modules/dashboard/guardian/dto/guardian-vote.dto.ts
import { IsEnum, IsString, IsUUID, MaxLength, MinLength } from 'class-validator';
export class GuardianVoteDto {
  @IsUUID() campaign_id: string = '';
  @IsEnum(['confirm', 'reject']) vote: 'confirm' | 'reject' = 'confirm';
  @IsString() @MinLength(10) @MaxLength(1000) rationale: string = '';
}
