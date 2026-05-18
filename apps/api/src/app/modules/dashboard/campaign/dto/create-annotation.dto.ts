import { IsEnum, IsOptional, IsString, IsUUID, MaxLength, MinLength } from 'class-validator';

export class CreateAnnotationDto {
  @IsString()
  @MinLength(1)
  @MaxLength(5000)
  content: string = '';

  @IsOptional()
  @IsEnum(['evidence', 'false_positive', 'needs_review', 'key_finding'])
  tag?: 'evidence' | 'false_positive' | 'needs_review' | 'key_finding';

  @IsOptional()
  @IsUUID()
  campaign_id?: string;
}
