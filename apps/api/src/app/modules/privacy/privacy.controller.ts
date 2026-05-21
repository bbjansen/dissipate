// apps/api/src/app/modules/privacy/privacy.controller.ts
import { Body, Controller, Get, Param, Post } from '@nestjs/common';
import { ApiTags, ApiOperation } from '@nestjs/swagger';
import { Public } from '../../../../../../libs/common/decorators/public.decorator';
import { PrivacyService } from './privacy.service';
import { PrivacyObjectionDto } from './dto/privacy-objection.dto';

@Public()
@ApiTags('Privacy')
@Controller({ path: 'privacy', version: '1' })
export class PrivacyController {
  constructor(private readonly privacyService: PrivacyService) {}

  @Post('objection')
  @ApiOperation({ summary: 'Submit a privacy objection for score review' })
  submitObjection(@Body() dto: PrivacyObjectionDto) {
    return this.privacyService.submitObjection(dto);
  }

  @Get('score-info/:pseudonym')
  getScoreInfo(@Param('pseudonym') pseudonym: string) {
    return this.privacyService.getScoreInfo(pseudonym);
  }
}
