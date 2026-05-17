import { Module } from '@nestjs/common';
import { ApiKeyGuard } from './guards/api-key.guard';
import { ApiKeyResolver } from './resolvers/api-key.resolver';
import { CollectorRateLimiter } from './rate-limiter/collector-rate-limiter';

@Module({
  providers: [ApiKeyGuard, ApiKeyResolver, CollectorRateLimiter],
  exports: [ApiKeyGuard, ApiKeyResolver, CollectorRateLimiter],
})
export class CollectorAuthModule {}
