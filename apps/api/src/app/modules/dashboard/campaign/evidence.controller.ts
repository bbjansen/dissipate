// apps/api/src/app/modules/dashboard/campaign/evidence.controller.ts
import { Controller, Get, Param } from '@nestjs/common';
import { PermalinkService } from './permalink.service';

@Controller({ path: 'evidence', version: '1' })
export class EvidenceController {
  constructor(private readonly permalinkService: PermalinkService) {}

  @Get(':hash')
  getEvidence(@Param('hash') hash: string) {
    return this.permalinkService.getEvidenceByHash(hash);
  }
}
