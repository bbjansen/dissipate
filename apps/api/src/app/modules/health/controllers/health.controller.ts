import { Controller, Get, HttpCode, HttpStatus } from '@nestjs/common';
import { Public } from '../../../../../../../libs/common/decorators/public.decorator';

@Public()
@Controller('health')
export class HealthController {
  @Get('live')
  @HttpCode(HttpStatus.OK)
  live() {
    return { status: 'ok' };
  }

  @Get('ready')
  @HttpCode(HttpStatus.OK)
  ready() {
    return { status: 'ok' };
  }
}
