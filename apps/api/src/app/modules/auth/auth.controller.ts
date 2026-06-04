// apps/api/src/app/modules/auth/auth.controller.ts
import {
  Body,
  Controller,
  Get,
  HttpCode,
  Post,
  Req,
  Request,
  Res,
  UnauthorizedException,
} from '@nestjs/common';
import { ApiTags, ApiOperation } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { Public } from '@dissipate/common/decorators/public.decorator';
import { AuthService, IssuedTokens, LoginResponse } from './auth.service';
import { AuthAccountRepository } from './auth-account.repository';
import { AuditService } from '../audit/audit.service';
import { LoginDto } from './dto/login.dto';
import { REFRESH_COOKIE_NAME } from './strategies/jwt-refresh.strategy';
import type { JwtAccessPayload } from '@dissipate/domain/auth/jwt-payload.interface';

const AUTH_THROTTLE = { auth: { limit: 5, ttl: 60_000 } };

/**
 * `dsp_refresh` cookie attributes. We pin SameSite=strict because the refresh
 * endpoint is only ever called from same-site contexts (the dashboard SPA).
 * Setting it to `lax` would weaken CSRF protection without any UX benefit.
 */
const REFRESH_COOKIE_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000; // 7 days, must match auth.service TTL.

function refreshCookieOptions(isProd: boolean) {
  return {
    httpOnly: true,
    secure: isProd, // Allow HTTP in local dev only — production demands HTTPS.
    sameSite: 'strict' as const,
    path: '/v1/auth',
    maxAge: REFRESH_COOKIE_MAX_AGE_MS,
  };
}

@ApiTags('Auth')
@Controller({ path: 'auth', version: '1' })
export class AuthController {
  constructor(
    private readonly authService: AuthService,
    private readonly accountRepo: AuthAccountRepository,
    private readonly auditService: AuditService
  ) {}

  @Public()
  @Post('login')
  @HttpCode(200)
  @Throttle(AUTH_THROTTLE)
  @ApiOperation({ summary: 'Authenticate with email and password' })
  async login(
    @Body() dto: LoginDto,
    @Res({ passthrough: true }) reply: any
  ): Promise<LoginResponse> {
    const tokens = await this.authService.login(dto.email, dto.password);
    this.setRefreshCookie(reply, tokens.refresh_token);
    this.auditService.log({
      actor_id: 'system:pre-auth',
      actor_email: dto.email,
      action: 'login',
      resource_type: 'session',
      details: { email: dto.email },
    });
    return this.stripRefreshFromBody(tokens);
  }

  @Public()
  @Post('refresh')
  @HttpCode(200)
  @Throttle(AUTH_THROTTLE)
  @ApiOperation({ summary: 'Rotate the refresh token cookie and issue a new access token' })
  async refresh(@Req() req: any, @Res({ passthrough: true }) reply: any): Promise<LoginResponse> {
    const cookieToken = req.cookies?.[REFRESH_COOKIE_NAME];
    if (!cookieToken) {
      throw new UnauthorizedException('Missing refresh cookie');
    }
    const tokens = await this.authService.refresh(cookieToken);
    this.setRefreshCookie(reply, tokens.refresh_token);
    return this.stripRefreshFromBody(tokens);
  }

  @Get('me')
  @ApiOperation({ summary: 'Get authenticated user profile' })
  async me(@Request() req: any) {
    const payload = req.user as JwtAccessPayload;
    const account = await this.accountRepo.findById(payload.sub);
    if (!account)
      return { id: payload.sub, role: payload.role, trust_score_band: payload.trust_score_band };
    return {
      id: account.id,
      email: account.email,
      role: account.role,
      display_name: account.display_name,
      trust_score_band: account.trust_score_band,
    };
  }

  @Post('logout')
  @HttpCode(204)
  async logout(@Request() req: any, @Res({ passthrough: true }) reply: any): Promise<void> {
    await this.authService.logout(req.user.jti);
    this.clearRefreshCookie(reply);
    this.auditService.log({
      actor_id: req.user.sub,
      action: 'logout',
      resource_type: 'session',
      details: { jti: req.user.jti },
    });
  }

  private setRefreshCookie(reply: any, refreshToken: string): void {
    const isProd = process.env['NODE_ENV'] === 'production';
    reply.setCookie(REFRESH_COOKIE_NAME, refreshToken, refreshCookieOptions(isProd));
  }

  private clearRefreshCookie(reply: any): void {
    const isProd = process.env['NODE_ENV'] === 'production';
    reply.clearCookie(REFRESH_COOKIE_NAME, {
      ...refreshCookieOptions(isProd),
      maxAge: 0,
    });
  }

  private stripRefreshFromBody(tokens: IssuedTokens): LoginResponse {
    // Refresh token MUST NOT appear in the JSON response body — it lives in
    // the HttpOnly cookie. We intentionally don't return it here so a future
    // refactor that logs the response cannot leak it.
    return {
      access_token: tokens.access_token,
      access_expires_in: tokens.access_expires_in,
      refresh_expires_in: tokens.refresh_expires_in,
    };
  }
}
