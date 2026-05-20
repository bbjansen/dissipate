import { IsOptional, IsString } from 'class-validator';

export class RequestGraphSyncDto {
  @IsOptional()
  @IsString()
  handle?: string; // Optional -- defaults to user's own X handle from JWT
}
