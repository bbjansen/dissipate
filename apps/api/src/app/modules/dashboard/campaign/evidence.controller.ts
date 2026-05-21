// apps/api/src/app/modules/dashboard/campaign/evidence.controller.ts
import { Controller, Get, Param } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Public } from '../../../../../../../libs/common/decorators/public.decorator';
import { PermalinkService } from './permalink.service';

@Public()
@ApiTags('Evidence')
@Controller({ path: 'evidence', version: '1' })
export class EvidenceController {
  constructor(private readonly permalinkService: PermalinkService) {}

  @Get(':hash')
  getEvidence(@Param('hash') hash: string) {
    return this.permalinkService.getEvidenceByHash(hash);
  }
}
