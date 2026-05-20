import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { AuditModule } from '../audit/audit.module';
import { XAuthController } from './x-auth.controller';
import { XAuthService } from './x-auth.service';
import { XAuthRepository } from './x-auth.repository';

@Module({
  imports: [AuthModule, AuditModule],
  controllers: [XAuthController],
  providers: [XAuthService, XAuthRepository],
  exports: [XAuthService, XAuthRepository],
})
export class XAuthModule {}
