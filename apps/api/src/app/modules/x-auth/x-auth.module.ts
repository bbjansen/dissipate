import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Collector } from '@dissipate/persistence/database/entities/collector.entity';
import { CommunityUser } from '@dissipate/persistence/database/entities/community-user.entity';
import { AuthModule } from '../auth/auth.module';
import { AuditModule } from '../audit/audit.module';
import { XApiClient } from './x-api.client';
import { XAuthController } from './x-auth.controller';
import { XAuthRepository } from './x-auth.repository';
import { XAuthService } from './x-auth.service';
import { XCommunityTokenRefresher } from './x-community-token.refresher';
import { XOauthStateStore } from './x-oauth-state.store';
import { XSessionIssuer } from './x-session.issuer';
import { XTokenCrypto } from './x-token.crypto';
import { XUserGateway } from './x-user.gateway';

@Module({
  imports: [TypeOrmModule.forFeature([CommunityUser, Collector]), AuthModule, AuditModule],
  controllers: [XAuthController],
  providers: [
    XAuthRepository,
    XOauthStateStore,
    XTokenCrypto,
    XApiClient,
    XSessionIssuer,
    XUserGateway,
    XAuthService,
    XCommunityTokenRefresher,
  ],
  exports: [XAuthService, XAuthRepository, XTokenCrypto, XCommunityTokenRefresher],
})
export class XAuthModule {}
