import { IsOptional, IsString, IsNotEmpty, MaxLength } from 'class-validator';

export class UpsertConfigDto {
  @IsNotEmpty()
  value: unknown;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  description?: string;
}
