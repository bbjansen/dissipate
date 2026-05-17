// libs/common/guards/jwt-auth.guard.ts
import { ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { JwtAccessPayload } from '../../domain/auth/jwt-payload.interface';

@Injectable()
export class JwtAuthGuard extends AuthGuard('jwt') {
  constructor(private readonly tokenRevocationService: any) {
    super();
  }

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isValid = await super.canActivate(context);

    const request = context.switchToHttp().getRequest();
    const payload = request.user as JwtAccessPayload;
    if (!isValid || !payload) throw new UnauthorizedException('Invalid token');
    const isRevoked = await this.tokenRevocationService.isRevoked(payload.jti);
    if (isRevoked) throw new UnauthorizedException('Token has been revoked');
    return true;
  }

  handleRequest<T = JwtAccessPayload>(err: Error, user: T): T {
    if (err || !user) throw err ?? new UnauthorizedException('Invalid token');
    return user;
  }
}
