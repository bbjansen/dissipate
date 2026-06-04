import {
  Controller,
  Get,
  Put,
  Post,
  Delete,
  Body,
  Query,
  Request,
  ParseIntPipe,
  DefaultValuePipe,
} from '@nestjs/common';
import { ApiTags, ApiBearerAuth } from '@nestjs/swagger';
import { NotificationsRepository } from './notifications.repository';
import { SubscribeDto } from './dto/subscribe.dto';
import { UpdatePreferencesDto } from './dto/preferences.dto';

@ApiTags('Notifications')
@ApiBearerAuth()
@Controller({ path: 'notifications', version: '1' })
export class NotificationsController {
  constructor(private readonly repo: NotificationsRepository) {}

  @Post('subscribe')
  subscribe(@Body() dto: SubscribeDto, @Request() req: any) {
    return this.repo.subscribe(req.user.sub, dto);
  }

  @Delete('subscribe')
  unsubscribe(@Query('endpoint') endpoint: string, @Request() req: any) {
    return this.repo.unsubscribe(req.user.sub, endpoint);
  }

  @Get('preferences')
  getPreferences(@Request() req: any) {
    return this.repo.getPreferences(req.user.sub);
  }

  @Put('preferences')
  updatePreferences(@Body() dto: UpdatePreferencesDto, @Request() req: any) {
    return this.repo.updatePreferences(req.user.sub, dto);
  }

  @Get('history')
  getHistory(
    @Query('page', new DefaultValuePipe(1), ParseIntPipe) page: number,
    @Query('limit', new DefaultValuePipe(25), ParseIntPipe) limit: number,
    @Request() req: any
  ) {
    return this.repo.getHistory(req.user.sub, page, limit);
  }
}
