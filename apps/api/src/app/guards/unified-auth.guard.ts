import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { IS_PUBLIC_KEY } from '@dissipate/common/decorators/public.decorator';
import { JwtAuthGuard } from '@dissipate/common/guards/jwt-auth.guard';
import { ApiKeyResolver } from '../modules/collector-auth/resolvers/api-key.resolver';

/**
 * The single front-door auth guard (replaces the bare JwtAuthGuard as the
 * global APP_GUARD). It accepts EITHER identity so the extension is a
 * first-class principal, not just X-logged-in users (ADR-010/018):
 *
 *   - `X-API-Key: dsp_col_…`  → resolves the collector; sets a `collector`
 *     principal (`req.user` + `req.collectorPayload`). RolesGuard already
 *     maps `collectorPayload` → role `collector`; the tier throttler reads it.
 *   - otherwise               → delegates to the JWT path unchanged
 *     (`@Public`, revocation, passport).
 *
 * Endpoints opt into collector access with `@CollectorOrCommunity()`;
 * `@CommunityAuth()` endpoints remain JWT-only until their data model is
 * collector-scoped.
 */
@Injectable()
export class UnifiedAuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly jwtGuard: JwtAuthGuard,
    private readonly apiKeyResolver: ApiKeyResolver
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) return true;

    const request = context.switchToHttp().getRequest();
    const apiKey = request.headers['x-api-key'];

    if (typeof apiKey === 'string' && apiKey.length > 0) {
      const meta = await this.apiKeyResolver.resolve(apiKey);
      if (!meta) throw new UnauthorizedException('Invalid collector key');
      request.user = {
        sub: meta.collector_id,
        role: 'collector',
        collector_id: meta.collector_id,
        tier: meta.tier,
      };
      request.collectorPayload = { collectorId: meta.collector_id, tier: meta.tier };
      request.collector = meta;
      return true;
    }

    // No collector key → unchanged JWT path (handles @Public + revocation).
    return this.jwtGuard.canActivate(context) as Promise<boolean>;
  }
}
