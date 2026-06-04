// apps/api/src/app/modules/auth/auth.service.ts
import { Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { TokenService } from '@dissipate/common/services/token.service';
import type { JwtRefreshPayload } from '@dissipate/domain/auth/jwt-payload.interface';
import { AuthAccountRepository } from './auth-account.repository.js';
import { LoginAttemptTracker } from './login-attempt.tracker.js';
import { TokenPairIssuer, type IssuedTokens } from './token-pair.issuer.js';
import { verifyPassword } from '../../../../../../libs/crypto/src/password';

// Static OWASP-strength scrypt hash of a fixed never-matching plaintext. Used
// by the login flow when the email does not exist, so the response time does
// not leak email-existence to a probing attacker (timing-oracle defense,
// Audit Finding #11). The plaintext chosen is NOT reachable from a real
// signup (rejected by the registration validator) so the hash is safe to
// embed verbatim.
const DUMMY_HASH =
  'scrypt$N=131072,r=8,p=1,dkLen=64$AAAAAAAAAAAAAAAAAAAAAA$5f_5JGE5HbOPdsZ3oee3_lJ881tHw5Sp1A4UlqCMhCw73kk9l4GG0TcP7X9O2_xhY3KYlCWY3hBhj1Hnu8wuOg';

export type { IssuedTokens } from './token-pair.issuer.js';

export interface LoginResponse {
  access_token: string;
  access_expires_in: number;
  refresh_expires_in: number;
}

/**
 * Orchestrates the dashboard email/password login flow. Delegates:
 *   - lockout state         → {@link LoginAttemptTracker}
 *   - JWT pair construction → {@link TokenPairIssuer}
 *   - account lookup        → {@link AuthAccountRepository}
 *
 * Refresh-token rotation + revocation continue to live in
 * {@link TokenService} (injected via {@link TokenPairIssuer} for issue,
 * referenced directly here for the rotate/revoke surface that does not
 * need TTL metadata).
 */
@Injectable()
export class AuthService {
  // eslint-disable-next-line max-params -- 4th dep is JwtService (auth-framework wiring; treated as ConfigService-class per spec §3.2 note).
  constructor(
    private readonly accountRepository: AuthAccountRepository,
    private readonly attemptTracker: LoginAttemptTracker,
    private readonly tokenPairIssuer: TokenPairIssuer,
    private readonly jwtService: JwtService,
    private readonly tokenService: TokenService
  ) {}

  async login(email: string, password: string): Promise<IssuedTokens> {
    const account = await this.accountRepository.findByEmail(email);
    if (!account) {
      // Run a dummy verify against a synthetic OWASP-strength hash to keep
      // response time independent of whether the email exists
      // (timing-oracle defense, Audit Finding #11). Don't disclose whether
      // the email exists — same UnauthorizedException shape as the bad-
      // password path. We cannot increment a lockout counter for an unknown
      // account without leaking which addresses are registered.
      await verifyPassword(password, DUMMY_HASH);
      throw new UnauthorizedException('Invalid credentials');
    }

    await this.attemptTracker.assertNotLocked(account.id);

    const isValid = await this.accountRepository.verifyPassword(account.id, password);
    if (!isValid) {
      await this.attemptTracker.recordFailedAttempt(account.id);
      throw new UnauthorizedException('Invalid credentials');
    }

    // Successful auth — clear any prior failure history so attackers can't
    // pin the account at N-1 attempts indefinitely.
    await this.attemptTracker.clearFailedAttempts(account.id);

    return this.tokenPairIssuer.issue(account);
  }

  async refresh(refreshToken: string): Promise<IssuedTokens> {
    if (!refreshToken) {
      throw new UnauthorizedException('Missing refresh token');
    }

    let payload: JwtRefreshPayload;
    try {
      payload = this.jwtService.verify<JwtRefreshPayload>(refreshToken, { algorithms: ['RS256'] });
    } catch {
      throw new UnauthorizedException('Invalid refresh token');
    }

    const userId = await this.tokenService.validateRefreshJti(payload.jti);
    if (!userId) throw new UnauthorizedException('Refresh token revoked or expired');

    // Rotate: revoke old JTI before issuing a new pair so a replay attack
    // can't use the same JTI twice.
    await this.tokenService.rotateRefresh(payload.jti);

    const account = await this.accountRepository.findById(payload.sub);
    if (!account) throw new UnauthorizedException('Account not found');

    return this.tokenPairIssuer.issue(account);
  }

  async logout(jti: string): Promise<void> {
    await this.tokenService.revokeAccess(jti);
  }

  async isRevoked(jti: string): Promise<boolean> {
    return this.tokenService.isRevoked(jti);
  }

  /**
   * Returns the number of failed attempts currently logged for `accountId`,
   * or 0 if none. Exposed for observability/tests.
   */
  async getFailedAttempts(accountId: string): Promise<number> {
    return this.attemptTracker.getFailedAttempts(accountId);
  }
}

// Re-exports kept so existing consumers of the old service surface keep working.
export { MAX_LOGIN_ATTEMPTS, LOCKOUT_WINDOW_SECONDS } from './login-attempt.tracker.js';
