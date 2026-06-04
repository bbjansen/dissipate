import { Inject, Injectable, UnauthorizedException } from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { ConfigService } from '@nestjs/config';
import Redis from 'ioredis';
import { REDIS_AUTH_CONNECTION } from '@dissipate/persistence/database/tokens';
import type { JwtRefreshPayload } from '@dissipate/domain/auth/jwt-payload.interface';

/**
 * Refresh tokens travel ONLY in the `dsp_refresh` HttpOnly cookie. We do not
 * accept refresh tokens out of the request body or Authorization header —
 * doing so would re-introduce the JS-readable-token risk the cookie design
 * exists to eliminate.
 */
export const REFRESH_COOKIE_NAME = 'dsp_refresh';

@Injectable()
export class JwtRefreshStrategy extends PassportStrategy(Strategy, 'jwt-refresh') {
  constructor(
    configService: ConfigService,
    @Inject(REDIS_AUTH_CONNECTION) private readonly redis: Redis
  ) {
    const publicKey = configService.get<string>('JWT_PUBLIC_KEY');
    if (!publicKey) {
      throw new Error('JWT_PUBLIC_KEY is required for the refresh-token strategy');
    }
    super({
      jwtFromRequest: ExtractJwt.fromExtractors([
        // eslint-disable-next-line @typescript-eslint/no-explicit-any -- passport-jwt extractor signature predates Fastify; req is an opaque Request bag here.
        (req: any) => req.cookies?.[REFRESH_COOKIE_NAME] ?? null,
      ]),
      ignoreExpiration: false,
      algorithms: ['RS256'],
      secretOrKey: publicKey,
      passReqToCallback: true,
    });
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- passport `validate(req, payload)` callback contract is `any` for the request bag.
  async validate(_req: any, payload: JwtRefreshPayload): Promise<JwtRefreshPayload> {
    const stored = await this.redis.get(`refresh:${payload.jti}`);
    if (!stored) {
      throw new UnauthorizedException('Refresh token revoked');
    }
    return payload;
  }
}
