// apps/api/src/app/modules/dashboard/campaign/evidence.controller.ts
import { Controller, Get, Param } from '@nestjs/common';
import { Public } from '../../../../../../../libs/common/decorators/public.decorator';
import { PermalinkService } from './permalink.service';

@Public()
@Controller({ path: 'evidence', version: '1' })
export class EvidenceController {
  constructor(private readonly permalinkService: PermalinkService) {}

  @Get(':hash')
  getEvidence(@Param('hash') hash: string) {
    return this.permalinkService.getEvidenceByHash(hash);
  }
}
