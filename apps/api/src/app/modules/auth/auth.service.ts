/* eslint-disable @typescript-eslint/no-explicit-any, max-params -- TODO: sub-project D, ref docs/audits/2026-06-04-monorepo-refactor-gap-audit.md */
// apps/api/src/app/modules/auth/auth.service.ts
import { HttpException, Inject, Injectable, Logger, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import Redis from 'ioredis';
import { TokenService } from '@dissipate/common/services/token.service';
import type { JwtRefreshPayload } from '@dissipate/domain/auth/jwt-payload.interface';
import { REDIS_AUTH_CONNECTION } from '@dissipate/persistence/database/tokens';
import { AuthAccountRepository } from './auth-account.repository';
import { verifyPassword } from '../../../../../../libs/crypto/src/password';

// Static OWASP-strength scrypt hash of a fixed never-matching plaintext. Used
// by the login flow when the email does not exist, so the response time does
// not leak email-existence to a probing attacker (timing-oracle defense,
// Audit Finding #11). The plaintext chosen is NOT reachable from a real
// signup (rejected by the registration validator) so the hash is safe to
// embed verbatim.
const DUMMY_HASH =
  'scrypt$N=131072,r=8,p=1,dkLen=64$AAAAAAAAAAAAAAAAAAAAAA$5f_5JGE5HbOPdsZ3oee3_lJ881tHw5Sp1A4UlqCMhCw73kk9l4GG0TcP7X9O2_xhY3KYlCWY3hBhj1Hnu8wuOg';

const ACCESS_TOKEN_TTL_SECONDS = 15 * 60; // 15 minutes
const REFRESH_TOKEN_TTL_SECONDS = 7 * 24 * 3600; // 7 days

/**
 * Brute-force defense parameters. The thresholds intentionally favour usability
 * over paranoia — five wrong passwords inside fifteen minutes is unusual enough
 * to warrant a temporary lockout, but mass false-positives (e.g. coffee on
 * keyboard) recover quickly.
 */
export const MAX_LOGIN_ATTEMPTS = 5;
export const LOCKOUT_WINDOW_SECONDS = 15 * 60; // 15 minutes
const LOCKOUT_KEY_PREFIX = 'login:lockout:';

/**
 * Public shape returned by login / refresh. The refresh token is delivered
 * via an HttpOnly cookie at the controller layer — clients never see it as
 * a JSON value, so the body only contains the access token and metadata.
 */
export interface IssuedTokens {
  access_token: string;
  refresh_token: string;
  access_expires_in: number;
  refresh_expires_in: number;
}

export interface LoginResponse {
  access_token: string;
  access_expires_in: number;
  refresh_expires_in: number;
}

/**
 * HTTP 423 Locked — the canonical status for "this account is temporarily
 * inaccessible due to too many failed attempts" (per RFC 4918 §11.3).
 * Nest's `HttpStatus` enum does not include 423 in v10, so we use the literal.
 */
const HTTP_LOCKED = 423;

class AccountLockedException extends HttpException {
  constructor(retryAfterSeconds: number) {
    super(
      {
        statusCode: HTTP_LOCKED,
        error: 'Locked',
        message: 'Account temporarily locked due to too many failed login attempts',
        retry_after_seconds: retryAfterSeconds,
      },
      HTTP_LOCKED
    );
  }
}

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    private readonly jwtService: JwtService,
    private readonly tokenService: TokenService,
    private readonly accountRepository: AuthAccountRepository,
    @Inject(REDIS_AUTH_CONNECTION) private readonly redis: Redis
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

    await this.assertNotLocked(account.id);

    const isValid = await this.accountRepository.verifyPassword(account.id, password);
    if (!isValid) {
      await this.recordFailedAttempt(account.id);
      throw new UnauthorizedException('Invalid credentials');
    }

    // Successful auth — clear any prior failure history so attackers can't
    // pin the account at N-1 attempts indefinitely.
    await this.clearFailedAttempts(account.id);

    return this.issueTokenPair(account);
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

    return this.issueTokenPair(account);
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
    const raw = await this.redis.get(this.lockoutKey(accountId));
    if (raw === null || raw === undefined) return 0;
    const parsed = parseInt(String(raw), 10);
    return Number.isFinite(parsed) ? parsed : 0;
  }

  private async assertNotLocked(accountId: string): Promise<void> {
    const attempts = await this.getFailedAttempts(accountId);
    if (attempts >= MAX_LOGIN_ATTEMPTS) {
      // We can't recover the original TTL cheaply without `ttl()`; fall back
      // to the window length so the caller has a reasonable retry hint.
      const ttl = await this.getRemainingLockoutSeconds(accountId);
      throw new AccountLockedException(ttl);
    }
  }

  private async recordFailedAttempt(accountId: string): Promise<void> {
    const key = this.lockoutKey(accountId);
    const current = await this.getFailedAttempts(accountId);
    const next = current + 1;
    // Always re-set with the TTL so the lockout window slides on each failure.
    await this.redis.set(key, String(next), 'EX', LOCKOUT_WINDOW_SECONDS);
  }

  private async clearFailedAttempts(accountId: string): Promise<void> {
    await this.redis.del(this.lockoutKey(accountId));
  }

  private async getRemainingLockoutSeconds(accountId: string): Promise<number> {
    if (typeof (this.redis as any).ttl === 'function') {
      const ttl = await this.redis.ttl(this.lockoutKey(accountId));
      if (typeof ttl === 'number' && ttl > 0) return ttl;
    }
    return LOCKOUT_WINDOW_SECONDS;
  }

  private lockoutKey(accountId: string): string {
    return `${LOCKOUT_KEY_PREFIX}${accountId}`;
  }

  private async issueTokenPair(account: {
    id: string;
    role: string;
    trust_score_band?: string | null;
  }): Promise<IssuedTokens> {
    const tokens = await this.tokenService.issueTokenPair({
      sub: account.id,
      role: account.role as any,
      trust_score_band: account.trust_score_band ?? 'C',
    });

    return {
      ...tokens,
      access_expires_in: ACCESS_TOKEN_TTL_SECONDS,
      refresh_expires_in: REFRESH_TOKEN_TTL_SECONDS,
    };
  }
}
