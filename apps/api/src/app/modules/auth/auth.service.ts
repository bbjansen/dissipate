import { Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { TokenService } from '../../../../../../libs/common/services/token.service';
import { JwtRefreshPayload } from '../../../../../../libs/domain/auth/jwt-payload.interface';
import { AuthAccountRepository } from './auth-account.repository';

@Injectable()
export class AuthService {
  constructor(
    private readonly jwtService: JwtService,
    private readonly tokenService: TokenService,
    private readonly accountRepository: AuthAccountRepository,
  ) {}

  async login(email: string, password: string): Promise<{ access_token: string; refresh_token: string }> {
    const account = await this.accountRepository.findByEmail(email);
    if (!account) throw new UnauthorizedException('Invalid credentials');

    const isValid = await this.accountRepository.verifyPassword(account.id, password);
    if (!isValid) throw new UnauthorizedException('Invalid credentials');

    return this.tokenService.issueTokenPair({
      sub: account.id,
      role: account.role as any,
      trust_score_band: account.trust_score_band ?? 'C',
    });
  }

  async refresh(refreshToken: string): Promise<{ access_token: string; refresh_token: string }> {
    let payload: JwtRefreshPayload;
    try {
      payload = this.jwtService.verify<JwtRefreshPayload>(refreshToken, { algorithms: ['RS256'] });
    } catch {
      throw new UnauthorizedException('Invalid refresh token');
    }

    const userId = await this.tokenService.validateRefreshJti(payload.jti);
    if (!userId) throw new UnauthorizedException('Refresh token revoked or expired');

    await this.tokenService.rotateRefresh(payload.jti);

    const account = await this.accountRepository.findById(payload.sub);
    if (!account) throw new UnauthorizedException('Account not found');

    return this.tokenService.issueTokenPair({
      sub: account.id,
      role: account.role as any,
      trust_score_band: account.trust_score_band ?? 'C',
    });
  }

  async logout(jti: string): Promise<void> {
    await this.tokenService.revokeAccess(jti);
  }

  async isRevoked(jti: string): Promise<boolean> {
    return this.tokenService.isRevoked(jti);
  }
}
