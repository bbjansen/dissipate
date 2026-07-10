import { Injectable, UnauthorizedException } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { JwtService } from '@nestjs/jwt';
import { ApiKeyResolver } from './resolvers/api-key.resolver';
import type { CollectorTier } from './dto/collector-meta.dto';

/** Short-lived collector access token — the extension exchanges its long-lived
 *  `dsp_col_` key for this so page/API calls never carry the root secret. */
const COLLECTOR_TOKEN_TTL_SECONDS = 15 * 60; // 15 minutes

export interface IssuedCollectorToken {
  access_token: string;
  token_type: 'Bearer';
  expires_in: number;
  collector_id: string;
  tier: CollectorTier;
}

/**
 * Exchanges a collector's long-lived `dsp_col_` key for a short-lived RS256 JWT
 * that asserts the collector's pseudonymous identity (extension-first auth).
 *
 * The key stays in the extension; everything downstream carries the JWT, which
 * expires quickly and can be re-minted. The JWT is signed with the same key /
 * issuer / audience as analyst tokens (JwtService config in AuthModule), so the
 * same public key verifies it. It carries `kind: 'collector'` so verifiers can
 * distinguish a collector subject from an analyst account.
 */
@Injectable()
export class CollectorTokenService {
  constructor(
    private readonly apiKeys: ApiKeyResolver,
    private readonly jwt: JwtService
  ) {}

  async issueToken(rawKey: string | undefined): Promise<IssuedCollectorToken> {
    const key = (rawKey ?? '').trim();
    if (!key.startsWith('dsp_col_')) {
      throw new UnauthorizedException('Missing or malformed collector key');
    }

    const meta = await this.apiKeys.resolve(key);
    if (!meta) {
      throw new UnauthorizedException('Unknown or inactive collector key');
    }

    const access_token = this.jwt.sign(
      {
        sub: meta.collector_id,
        kind: 'collector',
        tier: meta.tier,
        jti: randomUUID(),
      },
      { expiresIn: COLLECTOR_TOKEN_TTL_SECONDS }
    );

    return {
      access_token,
      token_type: 'Bearer',
      expires_in: COLLECTOR_TOKEN_TTL_SECONDS,
      collector_id: meta.collector_id,
      tier: meta.tier,
    };
  }
}
