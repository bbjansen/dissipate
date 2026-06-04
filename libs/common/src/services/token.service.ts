import { Inject, Injectable } from '@nestjs/common';
import { v4 as uuidv4 } from 'uuid';
import Redis from 'ioredis';
import { REDIS_AUTH_CONNECTION } from '@dissipate/infrastructure/database/tokens';
import type { AnalystRole } from '@dissipate/domain/auth/jwt-payload.interface';

const ACCESS_TOKEN_TTL_SECONDS = 15 * 60; // 15 minutes
const REFRESH_TOKEN_TTL_SECONDS = 7 * 24 * 3600; // 7 days

/** Minimal interface for JWT signing — avoids hard dependency on @nestjs/jwt from libs/ */
interface JwtSigner {
  sign(payload: Record<string, unknown>, options?: { expiresIn?: number }): string;
}

interface IssueTokenInput {
  sub: string;
  role: AnalystRole;
  trust_score_band: string;
  extraClaims?: Record<string, unknown>;
}

export const JWT_SIGNER = Symbol('JWT_SIGNER');

@Injectable()
export class TokenService {
  constructor(
    @Inject(JWT_SIGNER) private readonly jwtSigner: JwtSigner,
    @Inject(REDIS_AUTH_CONNECTION) private readonly redis: Redis
  ) {}

  async issueTokenPair(
    input: IssueTokenInput
  ): Promise<{ access_token: string; refresh_token: string }> {
    const accessJti = uuidv4();
    const refreshJti = uuidv4();

    const accessPayload = {
      sub: input.sub,
      role: input.role,
      trust_score_band: input.trust_score_band,
      jti: accessJti,
      ...input.extraClaims,
    };

    const refreshPayload = {
      sub: input.sub,
      jti: refreshJti,
    };

    const access_token = this.jwtSigner.sign(accessPayload, {
      expiresIn: ACCESS_TOKEN_TTL_SECONDS,
    });
    const refresh_token = this.jwtSigner.sign(refreshPayload, {
      expiresIn: REFRESH_TOKEN_TTL_SECONDS,
    });

    await this.redis.set(`refresh:${refreshJti}`, input.sub, 'EX', REFRESH_TOKEN_TTL_SECONDS);

    return { access_token, refresh_token };
  }

  async revokeAccess(jti: string): Promise<void> {
    await this.redis.set(`revoked:${jti}`, '1', 'EX', ACCESS_TOKEN_TTL_SECONDS);
  }

  async isRevoked(jti: string): Promise<boolean> {
    const val = await this.redis.get(`revoked:${jti}`);
    return val !== null && val !== undefined;
  }

  async validateRefreshJti(jti: string): Promise<string | null> {
    return this.redis.get(`refresh:${jti}`);
  }

  async rotateRefresh(oldJti: string): Promise<void> {
    await this.redis.del(`refresh:${oldJti}`);
  }
}
