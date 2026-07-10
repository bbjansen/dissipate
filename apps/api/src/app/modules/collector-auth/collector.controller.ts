import { Body, Controller, Headers, HttpCode, Post } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { Public } from '@dissipate/common/decorators/public.decorator';
import { CollectorEnrollmentService } from './collector-enrollment.service';
import { CollectorTokenService } from './collector-token.service';
import { EnrollCollectorDto } from './dto/enroll-collector.dto';

/**
 * Extension-first enrollment. Public + rate-limited: the browser extension
 * mints its own collector identity (a `dsp_col_` key) with no X login. This
 * is the entry point the whole extension-first product depends on.
 */
@Controller({ path: 'collectors', version: '1' })
export class CollectorController {
  constructor(
    private readonly enrollment: CollectorEnrollmentService,
    private readonly tokens: CollectorTokenService
  ) {}

  @Post('enroll')
  @Public()
  @HttpCode(201)
  // Tight bucket — one browser needs to enroll rarely; blunts key-farming.
  @Throttle({ enroll: { limit: 5, ttl: 60_000 } })
  async enroll(@Body() dto: EnrollCollectorDto) {
    const result = await this.enrollment.enroll({
      extensionVersion: dto.extension_version,
      fingerprint: dto.fingerprint,
    });
    return {
      collector_key: result.collector_key,
      collector_id: result.collector_id,
      tier: result.tier,
    };
  }

  /**
   * Exchange a long-lived `dsp_col_` key (X-API-Key header) for a short-lived
   * JWT that asserts the collector's identity. Lets the extension — and the
   * dashboard it authenticates — carry a rotating token instead of the root
   * secret. Public (the key IS the credential) + rate-limited.
   */
  @Post('token')
  @Public()
  @HttpCode(200)
  @Throttle({ token: { limit: 30, ttl: 60_000 } })
  async token(@Headers('x-api-key') apiKey?: string) {
    return this.tokens.issueToken(apiKey);
  }
}
