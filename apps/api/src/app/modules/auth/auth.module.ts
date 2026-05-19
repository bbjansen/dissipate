// apps/api/src/app/modules/auth/auth.module.ts
import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtModule, JwtService } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import { AuthAccountRepository } from './auth-account.repository';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { JwtStrategy } from './strategies/jwt.strategy';
import { JwtRefreshStrategy } from './strategies/jwt-refresh.strategy';
import { TokenService, JWT_SIGNER } from '../../../../../../libs/common/services/token.service';

@Module({
  imports: [
    PassportModule.register({ defaultStrategy: 'jwt' }),
    JwtModule.registerAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        privateKey: config.get<string>('JWT_PRIVATE_KEY') ?? '',
        publicKey: config.get<string>('JWT_PUBLIC_KEY') ?? '',
        signOptions: {
          algorithm: 'RS256',
          issuer: 'https://api.dissipate.io',
          audience: 'https://dashboard.dissipate.io',
        },
      }),
    }),
  ],
  controllers: [AuthController],
  providers: [
    AuthAccountRepository,
    AuthService,
    {
      provide: JWT_SIGNER,
      useExisting: JwtService,
    },
    TokenService,
    JwtStrategy,
    JwtRefreshStrategy,
  ],
  exports: [AuthService, TokenService, JWT_SIGNER, JwtModule],
})
export class AuthModule {}
