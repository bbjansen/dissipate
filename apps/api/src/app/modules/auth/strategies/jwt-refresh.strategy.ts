import { Inject, Injectable, UnauthorizedException } from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { ConfigService } from '@nestjs/config';
import Redis from 'ioredis';
import { REDIS_AUTH_CONNECTION } from '../../../../../../../infrastructure/database/tokens';
import { JwtRefreshPayload } from '../../../../../../../libs/domain/auth/jwt-payload.interface';

@Injectable()
export class JwtRefreshStrategy extends PassportStrategy(Strategy, 'jwt-refresh') {
  constructor(
    configService: ConfigService,
    @Inject(REDIS_AUTH_CONNECTION) private readonly redis: Redis,
  ) {
    super({
      jwtFromRequest: ExtractJwt.fromExtractors([
        (req: any) => req.cookies?.refresh_token ?? null,
      ]),
      ignoreExpiration: false,
      algorithms: ['RS256'],
      secretOrKey: configService.get<string>('JWT_PUBLIC_KEY'),
      passReqToCallback: true,
    });
  }

  async validate(req: any, payload: JwtRefreshPayload): Promise<JwtRefreshPayload> {
    const stored = await this.redis.get(`refresh:${payload.jti}`);
    if (!stored) {
      throw new UnauthorizedException('Refresh token revoked');
    }
    return payload;
  }
}
