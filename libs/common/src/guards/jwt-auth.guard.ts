import { ExecutionContext, Inject, Injectable, UnauthorizedException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { AuthGuard } from '@nestjs/passport';
import Redis from 'ioredis';
import { REDIS_AUTH_CONNECTION } from '@dissipate/infrastructure/database/tokens';
import { IS_PUBLIC_KEY } from '../decorators/public.decorator';
import type { JwtAccessPayload } from '@dissipate/domain/auth/jwt-payload.interface';

@Injectable()
export class JwtAuthGuard extends AuthGuard('jwt') {
  constructor(
    @Inject(Reflector) private readonly reflector: Reflector,
    @Inject(REDIS_AUTH_CONNECTION) private readonly redis: Redis,
  ) {
    super();
  }

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) return true;

    const isValid = await super.canActivate(context);

    const request = context.switchToHttp().getRequest();
    const payload = request.user as JwtAccessPayload;
    if (!isValid || !payload) throw new UnauthorizedException('Invalid token');
    const revoked = await this.redis.get(`revoked:${payload.jti}`);
    if (revoked) throw new UnauthorizedException('Token has been revoked');
    return true;
  }

  handleRequest<T = JwtAccessPayload>(err: Error, user: T): T {
    if (err || !user) throw err ?? new UnauthorizedException('Invalid token');
    return user;
  }
}
