import { Injectable, Logger, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { randomBytes } from 'crypto';
import { v4 as uuidv4 } from 'uuid';
import { XApiClient } from './x-api.client.js';
import type { CommunityUser } from './x-auth.repository.js';
import { XOauthStateStore } from './x-oauth-state.store.js';
import { XSessionIssuer, type IssuedXSession } from './x-session.issuer.js';
import { XUserGateway } from './x-user.gateway.js';
import type { AnalystRole } from '@dissipate/domain/auth/jwt-payload.interface';

/**
 * Orchestrates the X SSO OAuth flow: builds the authorize URL, handles
 * the callback (state validation, code-for-token exchange, profile
 * fetch, persistence, session issuance), and exposes the small set of
 * follow-up operations the controller needs.
 *
 * All HTTP I/O lives in {@link XApiClient}; persistence + token
 * encryption + collector-key issuance live in {@link XUserGateway};
 * Redis-backed PKCE / one-time-code storage lives in
 * {@link XOauthStateStore}; JWT pair construction + rotation + revocation
 * lives in {@link XSessionIssuer}.
 *
 * Per spec §3.2: only three business-dep slots are spent on the
 * orchestrator (state store, api client, session issuer); the
 * `XUserGateway` facade is exempt under §DI Rule 3's facade clause.
 */
@Injectable()
export class XAuthService {
  private readonly logger = new Logger(XAuthService.name);
  private readonly dashboardUrl: string;

  // eslint-disable-next-line max-params -- 4th dep is a facade (XUserGateway); facade exemption per spec §3.2.
  constructor(
    private readonly stateStore: XOauthStateStore,
    private readonly apiClient: XApiClient,
    private readonly sessionIssuer: XSessionIssuer,
    private readonly userGateway: XUserGateway,
    configService: ConfigService
  ) {
    this.dashboardUrl = configService.getOrThrow<string>('DASHBOARD_URL');
  }

  async generateAuthUrl(): Promise<string> {
    const state = uuidv4();
    const codeVerifier = randomBytes(32).toString('base64url');
    const codeChallenge = await this.apiClient.generateCodeChallenge(codeVerifier);
    await this.stateStore.saveAuthState(state, codeVerifier);
    return this.apiClient.buildAuthorizeUrl(state, codeChallenge);
  }

  async handleCallback(code: string, state: string): Promise<string> {
    const pkce = await this.stateStore.consumeAuthState(state);
    if (!pkce) {
      throw new UnauthorizedException('Invalid or expired OAuth state');
    }

    const xTokens = await this.apiClient.exchangeCodeForTokens(code, pkce.code_verifier);
    const profile = await this.apiClient.fetchProfile(xTokens.access_token);
    const { user } = await this.userGateway.upsertFromProfile(profile, xTokens);

    const tokens = await this.sessionIssuer.issue({
      sub: user.id,
      role: user.role as AnalystRole,
      extraClaims: { x_handle: user.x_handle, collector_tier: user.collector_tier },
    });

    const otc = uuidv4();
    await this.stateStore.saveOneTimeCode(otc, tokens);
    return `${this.dashboardUrl}/auth/x/callback?code=${otc}`;
  }

  async exchangeOneTimeCode(code: string): Promise<IssuedXSession | null> {
    return this.stateStore.consumeOneTimeCode(code);
  }

  async refresh(refreshToken: string): Promise<IssuedXSession> {
    const { sub } = await this.sessionIssuer.rotate(refreshToken);
    const user = await this.userGateway.findById(sub);
    if (!user) throw new UnauthorizedException('User not found');

    return this.sessionIssuer.issue({
      sub: user.id,
      role: user.role as AnalystRole,
      extraClaims: { x_handle: user.x_handle, collector_tier: user.collector_tier },
    });
  }

  async logout(jti: string): Promise<void> {
    await this.sessionIssuer.revoke(jti);
  }

  async getProfile(userId: string): Promise<CommunityUser | null> {
    return this.userGateway.findById(userId);
  }

  async updatePreferences(userId: string, preferences: Record<string, unknown>): Promise<void> {
    await this.userGateway.updatePreferences(userId, preferences);
  }

  async registerCollector(userId: string): Promise<{ collector_key: string }> {
    return this.userGateway.registerCollector(userId);
  }
}

// Re-export so existing direct imports from this module keep working.
export type { CommunityUser } from './x-auth.repository.js';
