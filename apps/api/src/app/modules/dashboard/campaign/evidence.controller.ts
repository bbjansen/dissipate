// apps/api/src/app/modules/dashboard/campaign/evidence.controller.ts
import { Controller, Get, Param } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Roles } from '@dissipate/common/decorators/roles.decorator';
import { PermalinkService } from './permalink.service';

/**
 * Evidence hashes reveal observation payload metadata — restrict to analysts
 * and above. Anonymous access would let anyone holding a hash exfiltrate
 * the underlying evidence record. JwtAuthGuard + RolesGuard are registered
 * as APP_GUARD in AppModule, so the @Roles decorator alone enforces both.
 */
@ApiTags('Evidence')
@Controller({ path: 'evidence', version: '1' })
@Roles('analyst', 'guardian', 'staff')
export class EvidenceController {
  constructor(private readonly permalinkService: PermalinkService) {}

  @Get(':hash')
  getEvidence(@Param('hash') hash: string) {
    return this.permalinkService.getEvidenceByHash(hash);
  }
}
