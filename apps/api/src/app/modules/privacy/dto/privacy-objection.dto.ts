// apps/api/src/app/modules/privacy/dto/privacy-objection.dto.ts
import {
  IsArray,
  IsBoolean,
  IsEmail,
  IsEnum,
  IsOptional,
  IsString,
  Equals,
  MaxLength,
  MinLength,
} from 'class-validator';
export class PrivacyObjectionDto {
  @IsEnum(['art21_objection', 'art22_objection', 'erasure_request', 'access_request'])
  request_type: string = '';
  @IsEmail() contact_email: string = '';
  @IsString() @MinLength(10) @MaxLength(5000) description: string = '';
  @IsOptional() @IsString() account_pseudonym?: string;
  @IsOptional() @IsArray() @IsString({ each: true }) platform_usernames?: string[];
  @IsBoolean()
  @Equals(true, { message: 'Privacy notice acknowledgement is required' })
  privacy_notice_acknowledged: boolean = false;
}
