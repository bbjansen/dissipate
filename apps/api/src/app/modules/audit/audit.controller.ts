import { Controller, Get, Param, Query } from '@nestjs/common';
import { ApiTags, ApiBearerAuth } from '@nestjs/swagger';
import { Roles } from '@dissipate/common/decorators/roles.decorator';
import { AuditService } from './audit.service';
import { AuditQueryDto } from './dto/audit-query.dto';

/**
 * The audit log discloses actor identities (analyst/guardian usernames)
 * alongside the actions they took. Browsing it should be limited to
 * roles that already see each other's actions in moderation flows.
 * Community-tier X users shouldn't see a global feed of who-did-what.
 */
@Roles('analyst', 'guardian', 'staff')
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
