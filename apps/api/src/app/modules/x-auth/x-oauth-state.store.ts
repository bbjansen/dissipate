import { Inject, Injectable } from '@nestjs/common';
import Redis from 'ioredis';
import { REDIS_AUTH_CONNECTION } from '@dissipate/persistence/database/tokens';

const OAUTH_STATE_TTL_SECONDS = 300; // 5 minutes
const ONE_TIME_CODE_TTL_SECONDS = 60; // 1 minute

interface PkceState {
  code_verifier: string;
}

export interface XSessionTokens {
  access_token: string;
  refresh_token: string;
}

/**
 * Redis-backed storage for the two short-lived secrets that the X OAuth
 * dance produces:
 *
 *  - `x-oauth:<state>`    — PKCE `code_verifier` per outbound auth URL
 *  - `x-otc:<code>`       — one-time exchange code → JWT pair after a
 *                           successful OAuth callback
 *
 * Both keys are single-use; the consumer reads and then immediately
 * deletes. TTLs are short enough that a stale write can't be replayed.
 */
@Injectable()
export class XOauthStateStore {
  constructor(@Inject(REDIS_AUTH_CONNECTION) private readonly redis: Redis) {}

  async saveAuthState(state: string, codeVerifier: string): Promise<void> {
    const payload: PkceState = { code_verifier: codeVerifier };
    await this.redis.set(
      this.authKey(state),
      JSON.stringify(payload),
      'EX',
      OAUTH_STATE_TTL_SECONDS
    );
  }

  async consumeAuthState(state: string): Promise<PkceState | null> {
    const raw = await this.redis.get(this.authKey(state));
    if (!raw) return null;
    await this.redis.del(this.authKey(state));
    return JSON.parse(raw) as PkceState;
  }

  async saveOneTimeCode(code: string, tokens: XSessionTokens): Promise<void> {
    await this.redis.set(
      this.otcKey(code),
      JSON.stringify(tokens),
      'EX',
      ONE_TIME_CODE_TTL_SECONDS
    );
  }

  async consumeOneTimeCode(code: string): Promise<XSessionTokens | null> {
    const raw = await this.redis.get(this.otcKey(code));
    if (!raw) return null;
    await this.redis.del(this.otcKey(code));
    return JSON.parse(raw) as XSessionTokens;
  }

  private authKey(state: string): string {
    return `x-oauth:${state}`;
  }

  private otcKey(code: string): string {
    return `x-otc:${code}`;
  }
}
