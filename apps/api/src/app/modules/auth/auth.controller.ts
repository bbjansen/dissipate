// apps/api/src/app/modules/auth/auth.controller.ts
import { Body, Controller, Get, HttpCode, Post, Request } from '@nestjs/common';
import { Public } from '../../../../../../libs/common/decorators/public.decorator';
import { AuthService } from './auth.service';
import { AuthAccountRepository } from './auth-account.repository';
import { LoginDto } from './dto/login.dto';
import { RefreshDto } from './dto/refresh.dto';
import type { JwtAccessPayload } from '../../../../../../libs/domain/auth/jwt-payload.interface';

@Controller({ path: 'auth', version: '1' })
export class AuthController {
  constructor(
    private readonly authService: AuthService,
    private readonly accountRepo: AuthAccountRepository,
  ) {}

  @Public()
  @Post('login')
  @HttpCode(200)
  async login(@Body() dto: LoginDto) {
    return this.authService.login(dto.email, dto.password);
  }

  @Public()
  @Post('refresh')
  @HttpCode(200)
  async refresh(@Body() dto: RefreshDto) {
    return this.authService.refresh(dto.refresh_token);
  }

  @Get('me')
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
  }
}
