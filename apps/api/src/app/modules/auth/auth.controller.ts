// apps/api/src/app/modules/auth/auth.controller.ts
import { Body, Controller, HttpCode, Post, Request, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../../../../../../libs/common/guards/jwt-auth.guard';
import { AuthService } from './auth.service';

export class LoginDto {
  email: string;
  password: string;
}

export class RefreshDto {
  refresh_token: string;
}

@Controller({ path: 'auth', version: '1' })
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Post('login')
  @HttpCode(200)
  async login(@Body() dto: LoginDto) {
    return this.authService.login(dto.email, dto.password);
  }

  @Post('refresh')
  @HttpCode(200)
  async refresh(@Body() dto: RefreshDto) {
    return this.authService.refresh(dto.refresh_token);
  }

  @Post('logout')
  @HttpCode(204)
  @UseGuards(JwtAuthGuard)
  async logout(@Request() req: any): Promise<void> {
    await this.authService.logout(req.user.jti);
  }
}
