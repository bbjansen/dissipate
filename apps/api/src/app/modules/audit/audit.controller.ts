import { Controller, Get, Param, Query } from '@nestjs/common';
import { Public } from '../../../../../../libs/common/decorators/public.decorator';
import { AuditService } from './audit.service';
import { AuditQueryDto } from './dto/audit-query.dto';

@Controller({ path: 'audit', version: '1' })
export class AuditController {
  constructor(private readonly auditService: AuditService) {}

  @Public()
  @Get()
  findAll(@Query() query: AuditQueryDto) {
    return this.auditService.findAll({
      page: query.page,
      limit: query.limit,
      actor_id: query.actor_id,
      action: query.action,
      resource_type: query.resource_type,
      from: query.from,
      to: query.to,
    });
  }

  @Public()
  @Get('resource/:type/:id')
  findByResource(@Param('type') type: string, @Param('id') id: string) {
    return this.auditService.findByResource(type, id);
  }
}
