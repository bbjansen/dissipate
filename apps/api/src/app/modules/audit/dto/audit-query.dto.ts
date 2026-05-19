import { IsISO8601, IsOptional, IsString, IsUUID } from 'class-validator';
import { PaginatedQuery } from '../../../../../../../libs/common/database/pagination.dto';

export class AuditQueryDto extends PaginatedQuery {
  @IsOptional() @IsUUID() actor_id?: string;
  @IsOptional() @IsString() action?: string;
  @IsOptional() @IsString() resource_type?: string;
  @IsOptional() @IsISO8601() from?: string;
  @IsOptional() @IsISO8601() to?: string;
}
