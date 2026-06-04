import {
  IsString,
  IsOptional,
  IsBoolean,
  IsObject,
  IsIn,
  MinLength,
  MaxLength,
} from 'class-validator';

export class CreateLayoutProfileDto {
  @IsString()
  @MinLength(1)
  @MaxLength(200)
  name: string;

  @IsString()
  @MinLength(1)
  page: string;

  @IsOptional()
  @IsString()
  layout_type?: string;

  @IsOptional()
  @IsObject()
  layout_data?: Record<string, unknown>;

  @IsOptional()
  @IsBoolean()
  is_default?: boolean;

  @IsOptional()
  @IsBoolean()
  is_shared?: boolean;

  @IsOptional()
  @IsString()
  role_default?: string;
}

export class UpdateLayoutProfileDto {
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(200)
  name?: string;

  @IsOptional()
  @IsObject()
  layout_data?: Record<string, unknown>;

  @IsOptional()
  @IsBoolean()
  is_default?: boolean;

  @IsOptional()
  @IsBoolean()
  is_shared?: boolean;

  @IsOptional()
  @IsString()
  role_default?: string;
}
