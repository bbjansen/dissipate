import { IsString, IsArray, ValidateNested, IsNumber, IsIn } from 'class-validator';
import { Type } from 'class-transformer';

export class GraphAccountItemDto {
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

export class GraphSyncResultPayloadDto {
  @IsString()
  user_id!: string;

  @IsString()
  platform!: string;

  @IsString()
  handle!: string;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => GraphAccountItemDto)
  accounts!: GraphAccountItemDto[];
}
