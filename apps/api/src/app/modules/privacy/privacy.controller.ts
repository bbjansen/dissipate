// apps/api/src/app/modules/privacy/privacy.controller.ts
import { Body, Controller, Get, Param, Post } from '@nestjs/common';
import { Public } from '../../../../../../libs/common/decorators/public.decorator';
import { PrivacyService } from './privacy.service';
import { PrivacyObjectionDto } from './dto/privacy-objection.dto';

@Public()
@Controller({ path: 'privacy', version: '1' })
export class PrivacyController {
  constructor(private readonly privacyService: PrivacyService) {}

  @Post('objection')
  submitObjection(@Body() dto: PrivacyObjectionDto) {
    return this.privacyService.submitObjection(dto);
  }

  @Get('score-info/:pseudonym')
  getScoreInfo(@Param('pseudonym') pseudonym: string) {
    return this.privacyService.getScoreInfo(pseudonym);
  }
}
