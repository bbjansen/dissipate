import {
  Body,
  Controller,
  Get,
  HttpCode,
  Patch,
  Post,
  Query,
  Request,
  Response,
  UnauthorizedException,
} from '@nestjs/common';
import { ApiTags, ApiBearerAuth, ApiOperation } from '@nestjs/swagger';
import { Public } from '../../../../../../libs/common/decorators/public.decorator';
import { Roles } from '../../../../../../libs/common/decorators/roles.decorator';
import { AuditService } from '../audit/audit.service';
import { XAuthService } from './x-auth.service';
import { XCallbackQueryDto } from './dto/x-callback-query.dto';
import { ExchangeCodeDto } from './dto/exchange-code.dto';
import { UpdatePreferencesDto } from './dto/update-preferences.dto';
import { RefreshTokenDto } from './dto/refresh-token.dto';
import type { Response as ExpressResponse } from 'express';

@ApiTags('X Auth')
@Controller({ path: 'auth/x', version: '1' })
export class XAuthController {
  constructor(
    private readonly xAuthService: XAuthService,
    private readonly auditService: AuditService,
  ) {}

  @Public()
  @Get()
  @ApiOperation({ summary: 'Initiate X (Twitter) OAuth authorization' })
  async authorize(@Response() res: ExpressResponse) {
    const url = await this.xAuthService.generateAuthUrl();
    res.redirect(302, url);
  }

  @Public()
  @Get('callback')
  async callback(
    @Query() query: XCallbackQueryDto,
    @Response() res: ExpressResponse,
  ) {
    const result = await this.xAuthService.handleCallback(query.code, query.state);
    res.redirect(302, result);
  }

  @Public()
  @Post('token')
  @HttpCode(200)
  @ApiOperation({ summary: 'Exchange one-time code for JWT tokens' })
  async exchangeCode(@Body() dto: ExchangeCodeDto) {
    const result = await this.xAuthService.exchangeOneTimeCode(dto.code);
    if (!result) throw new UnauthorizedException();
    return result;
  }

  @Public()
  @Post('refresh')
  @HttpCode(200)
  async refresh(@Body() dto: RefreshTokenDto) {
    return this.xAuthService.refresh(dto.refresh_token);
  }

  @Roles('community')
  @Get('me')
  async me(@Request() req: any) {
    const profile = await this.xAuthService.getProfile(req.user.sub);
    if (!profile) throw new UnauthorizedException();

    this.auditService.log({
      actor_id: req.user.sub,
      action: 'x_profile_view',
      resource_type: 'x_profile',
      resource_id: req.user.sub,
    });

    return {
      id: profile.id,
      x_user_id: profile.x_user_id,
      x_handle: profile.x_handle,
      x_display_name: profile.x_display_name,
      x_avatar_url: profile.x_avatar_url,
      x_banner_url: profile.x_banner_url,
      x_bio: profile.x_bio,
      x_location: profile.x_location,
      x_website_url: profile.x_website_url,
      x_verified: profile.x_verified,
      x_followers_count: profile.x_followers_count,
      x_following_count: profile.x_following_count,
      x_tweet_count: profile.x_tweet_count,
      role: profile.role,
      collector_tier: profile.collector_tier,
      token_balance: profile.token_balance,
      preferences: profile.preferences,
    };
  }

  @Roles('community')
  @Patch('preferences')
  @HttpCode(204)
  async updatePreferences(
    @Request() req: any,
    @Body() dto: UpdatePreferencesDto,
  ) {
    await this.xAuthService.updatePreferences(req.user.sub, dto.preferences);
  }

  @Roles('community')
  @Post('logout')
  @HttpCode(204)
  async logout(@Request() req: any): Promise<void> {
    await this.xAuthService.logout(req.user.jti);
    this.auditService.log({
      actor_id: req.user.sub,
      action: 'x_logout',
      resource_type: 'session',
      resource_id: req.user.jti,
    });
  }

  @Roles('community')
  @Post('collectors/register')
  @HttpCode(201)
  async registerCollector(@Request() req: any) {
    const result = await this.xAuthService.registerCollector(req.user.sub);

    this.auditService.log({
      actor_id: req.user.sub,
      action: 'collector_register',
      resource_type: 'collector',
      resource_id: req.user.sub,
    });

    return { collector_key: result.collector_key };
  }
}
