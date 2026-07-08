import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Collector } from '@dissipate/persistence/database/entities/collector.entity';
import { ApiKeyGuard } from './guards/api-key.guard';
import { ApiKeyResolver } from './resolvers/api-key.resolver';
import { CollectorRateLimiter } from './rate-limiter/collector-rate-limiter';
import { CollectorEnrollmentService } from './collector-enrollment.service';
import { CollectorController } from './collector.controller';

@Module({
  imports: [TypeOrmModule.forFeature([Collector])],
  controllers: [CollectorController],
  providers: [ApiKeyGuard, ApiKeyResolver, CollectorRateLimiter, CollectorEnrollmentService],
  exports: [ApiKeyGuard, ApiKeyResolver, CollectorRateLimiter, CollectorEnrollmentService],
})
export class CollectorAuthModule {}
