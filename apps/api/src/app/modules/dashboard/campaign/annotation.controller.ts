import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Request } from '@nestjs/common';
import { ApiTags, ApiBearerAuth } from '@nestjs/swagger';
import { Public } from '../../../../../../../libs/common/decorators/public.decorator';
import { Roles } from '../../../../../../../libs/common/decorators/roles.decorator';
import { AnnotationRepository } from './annotation.repository';
import { CreateAnnotationDto } from './dto/create-annotation.dto';

@ApiTags('Annotations')
@Controller({ path: 'observations', version: '1' })
export class AnnotationController {
  constructor(private readonly annotationRepo: AnnotationRepository) {}

  @Post(':id/annotations')
  @Roles('analyst', 'guardian', 'staff')
  createAnnotation(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CreateAnnotationDto,
    @Request() req: any,
  ) {
    return this.annotationRepo.createAnnotation({
      observation_id: id,
      ...(dto.campaign_id !== undefined ? { campaign_id: dto.campaign_id } : {}),
      author_id: req.user.sub,
      author_role: req.user.role ?? 'analyst',
      content: dto.content,
      ...(dto.tag !== undefined ? { tag: dto.tag } : {}),
    });
  }

  @Public()
  @Get(':id/annotations')
  getAnnotations(@Param('id', ParseUUIDPipe) id: string) {
    return this.annotationRepo.getAnnotations(id);
  }
}
