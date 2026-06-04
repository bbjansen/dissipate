import {
  IsArray,
  ArrayMinSize,
  ArrayMaxSize,
  ValidateNested,
  IsString,
  Length,
  IsOptional,
  IsUUID,
  IsInt,
  Min,
  Max,
} from 'class-validator';
import { Type } from 'class-transformer';
import { ObservationItemDto } from './observation-item.dto';

export class BatchObservationDto {
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(100)
  @ValidateNested({ each: true })
  @Type(() => ObservationItemDto)
  observations: ObservationItemDto[];

  @IsString()
  @Length(1, 32)
  extension_version: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(3)
  tier?: number;

  @IsOptional()
  @IsUUID(4)
  batch_id?: string;
}
