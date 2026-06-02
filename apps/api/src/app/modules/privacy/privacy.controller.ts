// apps/api/src/app/modules/privacy/privacy.controller.ts
import { Body, Controller, Get, Param, Post } from '@nestjs/common';
import { ApiTags, ApiOperation } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { Public } from '@dissipate/common/decorators/public.decorator';
import { Roles } from '@dissipate/common/decorators/roles.decorator';
import { PrivacyService } from './privacy.service';
import { PrivacyObjectionDto } from './dto/privacy-objection.dto';

/**
 * GDPR articles 21/22 give data subjects an unconditional right to object,
 * which means /objection must remain reachable without authentication —
 * forcing someone to create an account before they can refuse processing
 * would itself be unlawful.
 *
 * Public-but-throttled: 5 submissions per IP per hour. Legitimate users
 * file at most one objection per session; abuse vectors (bot floods,
 * spam) hit the cap immediately.
 */
const PRIVACY_OBJECTION_THROTTLE = {
  privacy: { limit: 5, ttl: 3_600_000 },
};

@ApiTags('Privacy')
@Controller({ path: 'privacy', version: '1' })
export class PrivacyController {
  constructor(private readonly privacyService: PrivacyService) {}

  @Public()
  @Post('objection')
  @Throttle(PRIVACY_OBJECTION_THROTTLE)
  @ApiOperation({ summary: 'Submit a privacy objection for score review (public, rate-limited)' })
  submitObjection(@Body() dto: PrivacyObjectionDto) {
    return this.privacyService.submitObjection(dto);
  }

  /**
   * Returns scoring metadata for a pseudonymized account. Although the
   * pseudonym is not raw PII, exposing scoring drivers anonymously would
   * let third parties enumerate the audit corpus — restrict to authenticated
   * analysts and above (JwtAuthGuard + RolesGuard are registered as APP_GUARD
   * in AppModule, so the @Roles decorator is sufficient).
   */
  @Get('score-info/:pseudonym')
  @Roles('analyst', 'guardian', 'staff')
  @ApiOperation({ summary: 'Get score metadata for an authenticated analyst' })
  getScoreInfo(@Param('pseudonym') pseudonym: string) {
    return this.privacyService.getScoreInfo(pseudonym);
  }
}
