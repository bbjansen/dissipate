import { IsString, IsOptional, IsArray, IsIn, MinLength, MaxLength } from 'class-validator';

export class CreateInvestigationDto {
  @IsString()
  @MinLength(1)
  @MaxLength(200)
  name: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  description?: string;

  @IsOptional()
  @IsIn(['low', 'medium', 'high', 'critical'])
  severity?: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  tags?: string[];
}

export class UpdateInvestigationDto {
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(200)
  name?: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  description?: string;

  @IsOptional()
  @IsIn(['open', 'in_progress', 'closed', 'archived'])
  status?: string;

  @IsOptional()
  @IsIn(['low', 'medium', 'high', 'critical'])
  severity?: string;
}

export class AddInvestigationItemDto {
  @IsString()
  @MinLength(1)
  item_type: string;

  @IsString()
  @MinLength(1)
  item_id: string;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  label?: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  notes?: string;
}

export class AddInvestigationNoteDto {
  @IsString()
  @MinLength(1)
  @MaxLength(5000)
  content: string;
}
