import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
  HttpException,
  HttpStatus,
} from '@nestjs/common';
import { ApiKeyResolver } from '../resolvers/api-key.resolver';
import { CollectorRateLimiter } from '../rate-limiter/collector-rate-limiter';

/** HMAC-SHA256 hex digest = 64 chars; 128 allows comfortable headroom. */
const MAX_API_KEY_LENGTH = 128;

@Injectable()
export class ApiKeyGuard implements CanActivate {
  constructor(
    private readonly resolver: ApiKeyResolver,
    private readonly rateLimiter: CollectorRateLimiter
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest();
    const rawKey = request.headers['x-api-key'];
    if (!rawKey || typeof rawKey !== 'string')
      throw new UnauthorizedException('X-API-Key header required');
    if (rawKey.length > MAX_API_KEY_LENGTH) throw new UnauthorizedException('Invalid API key');

    const meta = await this.resolver.resolve(rawKey);
    if (!meta) throw new UnauthorizedException('Invalid or revoked API key');

    const rateResult = await this.rateLimiter.check(meta.collector_id, meta.tier);
    if (!rateResult.allowed) {
      throw new HttpException(
        { message: 'Rate limit exceeded', retryAfter: rateResult.retryAfterSeconds },
        HttpStatus.TOO_MANY_REQUESTS
      );
    }

    request.collector = meta;
    return true;
  }
}
