import {
  IsString,
  IsArray,
  IsOptional,
  IsISO8601,
  ValidateNested,
  MaxLength,
  ArrayMinSize,
  ArrayMaxSize,
} from 'class-validator';
import { Type } from 'class-transformer';

export class ShieldAuditEventDto {
  @IsString()
  post_id_hash!: string;

  @IsString()
  rule_id!: string;

  @IsString()
  rule_type!: string;

  @IsString()
  action!: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  matched_value?: string;

  @IsISO8601()
  created_at!: string;
}

export class BatchShieldAuditDto {
  /**
   * Bounded by ArrayMinSize/ArrayMaxSize to prevent both empty payload
   * spam (size 0) and oversized batches that would amplify cost of
   * `ValidateNested` traversal and DB writes (size > 500). The 500-row
   * ceiling matches the shield ingestion pipeline's chunked-write
   * budget and keeps payloads well under the 10 MiB body cap.
   */
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(500)
  @ValidateNested({ each: true })
  @Type(() => ShieldAuditEventDto)
  events!: ShieldAuditEventDto[];
}

export class AccountScoreQueryDto {
  @IsOptional()
  @IsISO8601()
  since?: string;

  @IsOptional()
  @IsString()
  cursor?: string;
}

export interface AccountScoreItem {
  author_id_hash: string;
  automation_score: number | null;
  coordination_score: number | null;
  updated_at: string;
}

/** @deprecated Use CursorPaginatedResponse<AccountScoreItem> from shared pagination */
export interface AccountScoresResponse {
  accounts: AccountScoreItem[];
  cursor: string | null;
}
