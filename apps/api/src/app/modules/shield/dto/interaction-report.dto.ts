import { IsString, IsIn, IsISO8601 } from 'class-validator';

export class InteractionReportDto {
  @IsIn(['x_twitter'])
  platform!: 'x_twitter';

  @IsString()
  target_author_id_hash!: string;

  @IsString()
  target_post_id_hash!: string;

  @IsIn(['reply', 'like', 'retweet', 'quote'])
  interaction_type!: 'reply' | 'like' | 'retweet' | 'quote';

  @IsISO8601()
  observed_at!: string;
}
