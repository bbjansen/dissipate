import {
  IsEnum,
  IsString,
  IsNumber,
  IsBoolean,
  IsArray,
  IsOptional,
  IsObject,
  IsInt,
  Min,
  Max,
  Length,
  Matches,
  IsISO8601,
  ArrayMaxSize,
  ValidateIf,
} from 'class-validator';
import { PlatformType } from '../../../../../../../../libs/domain/src/enums/platform-type.enum';
import { ObservationTypeEnum } from '../../../../../../../../libs/domain/src/enums/observation-type.enum';
import { SentimentLabel } from '../../../../../../../../libs/domain/src/enums/sentiment-label.enum';
import { StegoTriage } from '../../../../../../../../libs/domain/src/enums/stego-triage.enum';

const HEX64 = /^[0-9a-f]{64}$/;

export class ObservationItemDto {
  @IsEnum(PlatformType)
  platform: PlatformType;

  @IsString()
  @Length(64, 64)
  @Matches(HEX64)
  platform_post_id: string;

  @IsString()
  @Length(64, 64)
  @Matches(HEX64)
  platform_author_id: string;

  @IsISO8601()
  observed_at: string;

  @IsEnum(ObservationTypeEnum)
  obs_type: ObservationTypeEnum;

  /** Privacy invariant: required, range [0.1, 10.0] per NIST SP 800-226 */
  @IsNumber()
  @Min(0.1)
  @Max(10.0)
  dp_epsilon: number;

  @IsOptional()
  @IsString()
  @Length(2, 12)
  language?: string;

  @IsOptional()
  @IsString()
  @Length(0, 560)
  text_excerpt?: string;

  @IsOptional()
  @IsString()
  @Length(64, 64)
  @Matches(HEX64)
  text_hash?: string;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(100000)
  text_length?: number;

  @IsOptional()
  @IsString()
  @Length(64, 64)
  @Matches(HEX64)
  cc_who?: string;

  @IsOptional()
  @IsString()
  @Length(64, 64)
  @Matches(HEX64)
  cc_whom?: string;

  @IsOptional()
  @IsString()
  @Length(0, 2048)
  cc_citing?: string;

  @IsOptional()
  @IsEnum(SentimentLabel)
  cc_sentiment?: SentimentLabel;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(100)
  cascade_depth?: number;

  @IsOptional()
  @IsString()
  @Length(64, 64)
  @Matches(HEX64)
  cascade_root_id?: string;

  // Validate only when a value is actually present. A normal top-level post
  // omits these (undefined), and `undefined !== null` is true — so the old
  // guard ran the hex validators on undefined and rejected every non-reply.
  @ValidateIf((o) => o.reply_to_id !== null && o.reply_to_id !== undefined)
  @IsString()
  @Length(64, 64)
  @Matches(HEX64)
  reply_to_id?: string | null;

  @ValidateIf((o) => o.repost_of_id !== null && o.repost_of_id !== undefined)
  @IsString()
  @Length(64, 64)
  @Matches(HEX64)
  repost_of_id?: string | null;

  @IsOptional() @IsInt() @Min(0) likes?: number;
  @IsOptional() @IsInt() @Min(0) reposts?: number;
  @IsOptional() @IsInt() @Min(0) replies?: number;
  @IsOptional() @IsInt() @Min(0) quotes?: number;
  @IsOptional() @IsInt() @Min(0) views?: number;
  @IsOptional() @IsInt() @Min(0) bookmarks?: number;

  @IsOptional() @IsInt() @Min(0) @Max(20) media_count?: number;
  @IsOptional() @IsBoolean() has_url?: boolean;
  @IsOptional() @IsBoolean() has_media?: boolean;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  @ArrayMaxSize(100)
  hashtags?: string[];

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  @ArrayMaxSize(50)
  urls?: string[];

  @IsOptional() @IsEnum(StegoTriage) stego_flag?: StegoTriage;
  @IsOptional() @IsNumber() @Min(0) @Max(1) stego_score?: number;

  @IsOptional() @IsISO8601() account_creation_date?: string;
  @IsOptional() @IsInt() @Min(0) followers?: number;
  @IsOptional() @IsInt() @Min(0) following?: number;
  @IsOptional() @IsNumber() @Min(0) posting_regularity?: number;

  @IsOptional()
  @IsString()
  @Length(0, 200)
  source_app?: string;

  @IsOptional()
  @IsString()
  @Length(0, 64)
  conversation_id?: string;

  @IsOptional()
  @IsBoolean()
  possibly_sensitive?: boolean;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  @ArrayMaxSize(10)
  media_keys?: string[];

  @IsOptional()
  @IsObject()
  platform_data?: Record<string, unknown>;
}
