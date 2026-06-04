import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Collector } from '@dissipate/infrastructure/database/entities/collector.entity';
import { CommunityUser } from '@dissipate/infrastructure/database/entities/community-user.entity';
import { AuthModule } from '../auth/auth.module';
import { AuditModule } from '../audit/audit.module';
import { XAuthController } from './x-auth.controller';
import { XAuthService } from './x-auth.service';
import { XAuthRepository } from './x-auth.repository';

@Module({
  imports: [TypeOrmModule.forFeature([CommunityUser, Collector]), AuthModule, AuditModule],
  controllers: [XAuthController],
  providers: [XAuthService, XAuthRepository],
  exports: [XAuthService, XAuthRepository],
})
export class XAuthModule {}
