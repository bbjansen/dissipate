import { Controller, Get, Param, Query } from '@nestjs/common';
import { ApiTags, ApiBearerAuth } from '@nestjs/swagger';
import { CommunityAuth } from '../../../../../../libs/common/decorators/community-auth.decorator';
import { AuditService } from './audit.service';
import { AuditQueryDto } from './dto/audit-query.dto';

@CommunityAuth()
@ApiTags('Audit')
@ApiBearerAuth()
@Controller({ path: 'audit', version: '1' })
export class AuditController {
  constructor(private readonly auditService: AuditService) {}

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

  @Get('resource/:type/:id')
  findByResource(@Param('type') type: string, @Param('id') id: string) {
    return this.auditService.findByResource(type, id);
  }
}
