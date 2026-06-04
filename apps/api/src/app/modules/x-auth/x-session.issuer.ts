import { Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { TokenService } from '@dissipate/common/services/token.service';
import type { AnalystRole } from '@dissipate/domain/auth/jwt-payload.interface';

export interface XSessionClaims {
  sub: string;
  role: AnalystRole;
  extraClaims?: Record<string, unknown>;
}

export interface IssuedXSession {
  access_token: string;
  refresh_token: string;
}

/**
 * Façade that the X auth orchestrator uses to issue, rotate, and revoke
 * the JWT pair backing an X-SSO session. Wraps {@link TokenService}
 * (which owns Redis-backed refresh/revocation state) and {@link JwtService}
 * (which owns RS256 verification) so {@link XAuthService} only depends
 * on a single token-related collaborator. Per spec §3.2 these are
 * treated as auth-framework wiring (analogous to ConfigService) — see
 * NESTJS-STANDARDS-FULL §DI Rule 3.
 */
@Injectable()
export class XSessionIssuer {
  constructor(
    private readonly tokenService: TokenService,
    private readonly jwtService: JwtService
  ) {}

  async issue(claims: XSessionClaims): Promise<IssuedXSession> {
    const payload = {
      sub: claims.sub,
      role: claims.role,
      trust_score_band: 'C',
      ...(claims.extraClaims ? { extraClaims: claims.extraClaims } : {}),
    };
    return this.tokenService.issueTokenPair(payload);
  }

  /**
   * Verify a refresh token, validate the JTI is still live in Redis,
   * rotate (revoke the old JTI) and return the validated subject so the
   * caller can hydrate user state before re-issuing.
   */
  async rotate(refreshToken: string): Promise<{ sub: string }> {
    let payload: { sub: string; jti: string };
    try {
      payload = this.jwtService.verify(refreshToken, { algorithms: ['RS256'] });
    } catch {
      throw new UnauthorizedException('Invalid refresh token');
    }

    const userId = await this.tokenService.validateRefreshJti(payload.jti);
    if (!userId) {
      throw new UnauthorizedException('Refresh token revoked or expired');
    }

    await this.tokenService.rotateRefresh(payload.jti);
    return { sub: payload.sub };
  }

  async revoke(jti: string): Promise<void> {
    await this.tokenService.revokeAccess(jti);
  }
}
