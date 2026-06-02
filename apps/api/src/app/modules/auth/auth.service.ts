import { Injectable, Logger, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { TokenService } from '@dissipate/common/services/token.service';
import { JwtRefreshPayload } from '../../../../../../libs/domain/auth/jwt-payload.interface';
import { AuthAccountRepository } from './auth-account.repository';
import { hashPassword, verifyPassword } from '../../../../../../libs/crypto/src/password';

// Static OWASP-strength scrypt hash of a fixed never-matching plaintext. Used
// by the login flow when the email does not exist, so the response time does
// not leak email-existence to a probing attacker. Generated once via
// hashPassword('___DISSIPATE_DUMMY_NEVER_MATCH___'); pasted here so the
// process does not pay the hashing cost on every cold start. The plaintext
// chosen is NOT reachable from a real signup (rejected by the registration
// validator) so the hash is safe to embed verbatim.
const DUMMY_HASH =
  'scrypt$N=131072,r=8,p=1,dkLen=64$AAAAAAAAAAAAAAAAAAAAAA$5f_5JGE5HbOPdsZ3oee3_lJ881tHw5Sp1A4UlqCMhCw73kk9l4GG0TcP7X9O2_xhY3KYlCWY3hBhj1Hnu8wuOg';

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    private readonly jwtService: JwtService,
    private readonly tokenService: TokenService,
    private readonly accountRepository: AuthAccountRepository,
  ) {}

  async login(email: string, password: string): Promise<{ access_token: string; refresh_token: string }> {
    const account = await this.accountRepository.findByEmail(email);
    if (!account) {
      // Run a dummy verify against a synthetic OWASP-strength hash to keep
      // response time independent of whether the email exists
      // (timing-oracle defense, Finding #11).
      await verifyPassword(password, DUMMY_HASH);
      throw new UnauthorizedException('Invalid credentials');
    }

    const verify = await verifyPassword(password, account.password_hash);
    if (!verify.ok) throw new UnauthorizedException('Invalid credentials');

    // Finding #11: opportunistic password-hash upgrade. If the stored hash
    // uses weaker-than-OWASP scrypt params, we now have the plaintext (it
    // verified) and the user is about to receive a token — rehash and persist
    // before responding. Failures are logged but not fatal (the user is still
    // authenticated; the next login will retry).
    if (verify.needsRehash) {
      try {
        const newHash = await hashPassword(password);
        await this.accountRepository.updatePasswordHash(account.id, newHash);
      } catch (err) {
        this.logger.warn(
          `Failed to upgrade password hash for account ${account.id}: ${(err as Error).message}`,
        );
      }
    }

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
