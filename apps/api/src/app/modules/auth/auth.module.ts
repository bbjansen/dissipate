// apps/api/src/app/modules/auth/auth.module.ts
import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtModule, JwtService } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import { TypeOrmModule } from '@nestjs/typeorm';
import { DashboardUser } from '@dissipate/persistence/database/entities/dashboard-user.entity';
import { AuthAccountRepository } from './auth-account.repository';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { LoginAttemptTracker } from './login-attempt.tracker';
import { TokenPairIssuer } from './token-pair.issuer';
import { JwtStrategy } from './strategies/jwt.strategy';
import { JwtRefreshStrategy } from './strategies/jwt-refresh.strategy';
import { TokenService, JWT_SIGNER } from '@dissipate/common/services/token.service';

/**
 * Reads a required JWT key off ConfigService and fails fast if absent.
 *
 * `ingestion-config.schema.ts` already validates these at startup, but we
 * defend in depth — if someone bypasses the schema (e.g. moves a value into
 * an unvalidated provider), bootstrapping must still abort rather than silently
 * sign or verify with `undefined`.
 */
function requireKey(config: ConfigService, name: string): string {
  const value = config.get<string>(name);
  if (!value) {
    throw new Error(
      `${name} is required. Refusing to start auth subsystem without a valid RS256 key.`
    );
  }
  return value;
}

@Module({
  imports: [
    TypeOrmModule.forFeature([DashboardUser]),
    PassportModule.register({ defaultStrategy: 'jwt' }),
    JwtModule.registerAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        privateKey: requireKey(config, 'JWT_PRIVATE_KEY'),
        publicKey: requireKey(config, 'JWT_PUBLIC_KEY'),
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
    LoginAttemptTracker,
    TokenPairIssuer,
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
