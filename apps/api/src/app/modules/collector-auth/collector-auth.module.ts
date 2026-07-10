import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Collector } from '@dissipate/persistence/database/entities/collector.entity';
import { AuthModule } from '../auth/auth.module';
import { ApiKeyGuard } from './guards/api-key.guard';
import { ApiKeyResolver } from './resolvers/api-key.resolver';
import { CollectorRateLimiter } from './rate-limiter/collector-rate-limiter';
import { CollectorEnrollmentService } from './collector-enrollment.service';
import { CollectorTokenService } from './collector-token.service';
import { CollectorController } from './collector.controller';

@Module({
  // AuthModule provides the RS256-configured JwtService used to sign collector tokens.
  imports: [TypeOrmModule.forFeature([Collector]), AuthModule],
  controllers: [CollectorController],
  providers: [
    ApiKeyGuard,
    ApiKeyResolver,
    CollectorRateLimiter,
    CollectorEnrollmentService,
    CollectorTokenService,
  ],
  exports: [ApiKeyGuard, ApiKeyResolver, CollectorRateLimiter, CollectorEnrollmentService],
})
export class CollectorAuthModule {}
