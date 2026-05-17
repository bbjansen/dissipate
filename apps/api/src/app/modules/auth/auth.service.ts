// apps/api/src/app/modules/auth/auth.service.ts
import { Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { v4 as uuidv4 } from 'uuid';
import { JwtAccessPayload, JwtRefreshPayload } from '../../../../../../libs/domain/auth/jwt-payload.interface';

const ACCESS_TOKEN_TTL_SECONDS = 15 * 60;       // 15 minutes
const REFRESH_TOKEN_TTL_SECONDS = 7 * 24 * 3600; // 7 days

@Injectable()
export class AuthService {
  constructor(
    private readonly jwtService: JwtService,
    private readonly accountRepository: any,
    private readonly redis: any,
  ) {}

  async login(email: string, password: string): Promise<{ access_token: string; refresh_token: string }> {
    const account = await this.accountRepository.findByEmail(email);
    if (!account) throw new UnauthorizedException('Invalid credentials');

    const isValid = await this.accountRepository.verifyPassword(account.id, password);
    if (!isValid) throw new UnauthorizedException('Invalid credentials');

    return this.issueTokenPair(account);
  }

  async refresh(refreshToken: string): Promise<{ access_token: string; refresh_token: string }> {
    let payload: JwtRefreshPayload;
    try {
      payload = this.jwtService.verify<JwtRefreshPayload>(refreshToken, { algorithms: ['RS256'] });
    } catch {
      throw new UnauthorizedException('Invalid refresh token');
    }

    const stored = await this.redis.get(`refresh:${payload.jti}`);
    if (!stored) throw new UnauthorizedException('Refresh token revoked or expired');

    // Rotate: revoke old JTI
    await this.redis.del(`refresh:${payload.jti}`);

    const account = await this.accountRepository.findById(payload.sub);
    if (!account) throw new UnauthorizedException('Account not found');

    return this.issueTokenPair(account);
  }

  async logout(jti: string): Promise<void> {
    // Revoke the access token JTI for the remainder of its TTL
    await this.redis.set(`revoked:${jti}`, '1', ACCESS_TOKEN_TTL_SECONDS);
  }

  async isRevoked(jti: string): Promise<boolean> {
    const val = await this.redis.get(`revoked:${jti}`);
    return val !== null && val !== undefined;
  }

  private async issueTokenPair(account: any): Promise<{ access_token: string; refresh_token: string }> {
    const accessJti = uuidv4();
    const refreshJti = uuidv4();

    const accessPayload: Omit<JwtAccessPayload, 'iat' | 'exp'> = {
      sub: account.id,
      role: account.role,
      trust_score_band: account.trust_score_band ?? 'C',
      jti: accessJti,
    };

    const refreshPayload: Omit<JwtRefreshPayload, 'iat' | 'exp'> = {
      sub: account.id,
      jti: refreshJti,
    };

    const access_token = this.jwtService.sign(accessPayload, { expiresIn: ACCESS_TOKEN_TTL_SECONDS });
    const refresh_token = this.jwtService.sign(refreshPayload, { expiresIn: REFRESH_TOKEN_TTL_SECONDS });

    // Store refresh JTI in Redis to enable revocation
    await this.redis.set(`refresh:${refreshJti}`, account.id, REFRESH_TOKEN_TTL_SECONDS);

    return { access_token, refresh_token };
  }
}
