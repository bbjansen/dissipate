import { Injectable } from '@nestjs/common';
import { TokenService } from '@dissipate/common/services/token.service';
import type { AnalystRole } from '@dissipate/domain/auth/jwt-payload.interface';

const ACCESS_TOKEN_TTL_SECONDS = 15 * 60; // 15 minutes
const REFRESH_TOKEN_TTL_SECONDS = 7 * 24 * 3600; // 7 days

export interface IssuedTokens {
  access_token: string;
  refresh_token: string;
  access_expires_in: number;
  refresh_expires_in: number;
}

export interface AccountForTokens {
  id: string;
  role: string;
  trust_score_band?: string | null;
}

/**
 * Issues a JWT pair plus the TTL metadata callers need to set the
 * refresh-cookie expiry. Thin wrapper around {@link TokenService} so
 * `AuthService` does not depend on both the issuer + JWT modules
 * (keeps the orchestrator inside the 3-business-dep cap, per spec §3.4).
 */
@Injectable()
export class TokenPairIssuer {
  constructor(private readonly tokenService: TokenService) {}

  async issue(account: AccountForTokens): Promise<IssuedTokens> {
    const tokens = await this.tokenService.issueTokenPair({
      sub: account.id,
      role: account.role as AnalystRole,
      trust_score_band: account.trust_score_band ?? 'C',
    });

    return {
      ...tokens,
      access_expires_in: ACCESS_TOKEN_TTL_SECONDS,
      refresh_expires_in: REFRESH_TOKEN_TTL_SECONDS,
    };
  }
}
