import {
  IsEnum,
  IsISO8601,
  IsInt,
  Min,
  Max,
  IsArray,
  IsString,
  ArrayMaxSize,
  IsNumber,
  IsOptional,
  IsObject,
  Length,
} from 'class-validator';
import { PlatformType } from '../../../../../../../../libs/domain/src/enums/platform-type.enum';
import { ObservationTypeEnum } from '../../../../../../../../libs/domain/src/enums/observation-type.enum';

export class Tier3SignalDto {
  @IsEnum(PlatformType)
  platform: PlatformType;

  @IsISO8601() window_start: string;
  @IsISO8601() window_end: string;

  /**
   * Minimum aggregate threshold: post_count >= 50 per ADR-006 §4.
   * This is a supplementary aggregation floor, NOT k-anonymity pseudonymization.
   */
  @IsInt()
  @Min(50)
  @Max(100000)
  post_count: number;

  @IsInt()
  @Min(10)
  @Max(50000)
  author_count: number;

  @IsObject()
  obs_type_distribution: Partial<Record<ObservationTypeEnum, number>>;

  @IsArray()
  @IsString({ each: true })
  @ArrayMaxSize(50)
  top_hashtags: string[];

  @IsOptional() @IsInt() @Min(0) co_tweet_count?: number;
  @IsOptional() @IsInt() @Min(0) co_link_count?: number;

  @IsNumber()
  @Min(0.1)
  @Max(10.0)
  dp_epsilon: number;

  @IsString()
  @Length(1, 32)
  extension_version: string;
}
