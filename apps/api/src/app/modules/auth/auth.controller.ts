// apps/api/src/app/modules/auth/auth.controller.ts
import { Body, Controller, Get, HttpCode, Post, Request } from '@nestjs/common';
import { ApiTags, ApiBearerAuth, ApiOperation } from '@nestjs/swagger';
import { Public } from '../../../../../../libs/common/decorators/public.decorator';
import { AuthService } from './auth.service';
import { AuthAccountRepository } from './auth-account.repository';
import { AuditService } from '../audit/audit.service';
import { LoginDto } from './dto/login.dto';
import { RefreshDto } from './dto/refresh.dto';
import type { JwtAccessPayload } from '../../../../../../libs/domain/auth/jwt-payload.interface';

@ApiTags('Auth')
@Controller({ path: 'auth', version: '1' })
export class AuthController {
  constructor(
    private readonly authService: AuthService,
    private readonly accountRepo: AuthAccountRepository,
    private readonly auditService: AuditService,
  ) {}

  @Public()
  @Post('login')
  @HttpCode(200)
  @ApiOperation({ summary: 'Authenticate with email and password' })
  async login(@Body() dto: LoginDto) {
    const result = await this.authService.login(dto.email, dto.password);
    this.auditService.log({ actor_id: 'system:pre-auth', actor_email: dto.email, action: 'login', resource_type: 'session', details: { email: dto.email } });
    return result;
  }

  @Public()
  @Post('refresh')
  @HttpCode(200)
  async refresh(@Body() dto: RefreshDto) {
    return this.authService.refresh(dto.refresh_token);
  }

  @Get('me')
  @ApiOperation({ summary: 'Get authenticated user profile' })
  async me(@Request() req: any) {
    const payload = req.user as JwtAccessPayload;
    const account = await this.accountRepo.findById(payload.sub);
    if (!account) return { id: payload.sub, role: payload.role, trust_score_band: payload.trust_score_band };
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
  async logout(@Request() req: any): Promise<void> {
    await this.authService.logout(req.user.jti);
    this.auditService.log({ actor_id: req.user.sub, action: 'logout', resource_type: 'session', details: { jti: req.user.jti } });
  }
}
