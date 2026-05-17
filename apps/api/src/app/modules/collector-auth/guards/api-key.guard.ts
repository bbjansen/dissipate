import { CanActivate, ExecutionContext, Injectable, UnauthorizedException, HttpException, HttpStatus } from '@nestjs/common';
import { ApiKeyResolver } from '../resolvers/api-key.resolver';
import { CollectorRateLimiter } from '../rate-limiter/collector-rate-limiter';

@Injectable()
export class ApiKeyGuard implements CanActivate {
  constructor(
    private readonly resolver: ApiKeyResolver,
    private readonly rateLimiter: CollectorRateLimiter,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest();
    const rawKey = request.headers['x-api-key'];
    if (!rawKey) throw new UnauthorizedException('X-API-Key header required');

    const meta = await this.resolver.resolve(rawKey);
    if (!meta) throw new UnauthorizedException('Invalid or revoked API key');

    const rateResult = await this.rateLimiter.check(meta.collector_id, meta.tier);
    if (!rateResult.allowed) {
      throw new HttpException(
        { message: 'Rate limit exceeded', retryAfter: rateResult.retryAfterSeconds },
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    request.collector = meta;
    return true;
  }
}
