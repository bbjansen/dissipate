import { IsString, IsArray, ValidateNested, IsNumber, IsIn } from 'class-validator';
import { Type } from 'class-transformer';

export class ScanAccountItemDto {
  @IsString()
  rest_id!: string;

  @IsString()
  screen_name!: string;

  @IsNumber()
  followers_count!: number;

  @IsNumber()
  friends_count!: number;

  @IsString()
  created_at!: string;

  @IsIn(['follows', 'followed_by'])
  relationship!: 'follows' | 'followed_by';
}

export class ScanResultPayloadDto {
  @IsString()
  user_id!: string;

  @IsString()
  platform!: string;

  @IsString()
  handle!: string;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ScanAccountItemDto)
  accounts!: ScanAccountItemDto[];
}
