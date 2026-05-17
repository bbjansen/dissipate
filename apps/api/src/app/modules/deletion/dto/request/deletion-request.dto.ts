import { IsOptional, IsString, Length, IsBoolean, IsUUID } from 'class-validator';

export class DeletionRequestDto {
  @IsOptional() @IsString() @Length(0, 1000) reason?: string;
  @IsOptional() @IsBoolean() immediate?: boolean;
  @IsUUID(4) confirm_collector_id: string;
}
