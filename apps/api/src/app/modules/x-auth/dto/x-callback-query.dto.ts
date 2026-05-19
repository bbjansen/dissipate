import { IsNotEmpty, IsString } from 'class-validator';

export class XCallbackQueryDto {
  @IsString()
  @IsNotEmpty()
  code!: string;

  @IsString()
  @IsNotEmpty()
  state!: string;
}
