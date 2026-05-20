import { IsOptional, IsString } from 'class-validator';

export class RequestScanDto {
  @IsOptional()
  @IsString()
  handle?: string; // Optional -- defaults to user's own X handle from JWT
}
