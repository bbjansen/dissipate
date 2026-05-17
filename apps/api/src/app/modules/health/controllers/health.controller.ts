import { Controller, Get, HttpCode, HttpStatus } from '@nestjs/common';
import { HealthCheck, HealthCheckService, DiskHealthIndicator } from '@nestjs/terminus';

@Controller('health')
export class HealthController {
  constructor(
    private readonly health: HealthCheckService,
    private readonly disk: DiskHealthIndicator,
  ) {}

  @Get('live')
  @HttpCode(HttpStatus.OK)
  @HealthCheck()
  live() {
    return this.health.check([
      () => this.disk.checkStorage('storage', { thresholdPercent: 0.9, path: '/' }),
    ]);
  }

  @Get('ready')
  @HttpCode(HttpStatus.OK)
  @HealthCheck()
  ready() {
    // Full checks added when DB/Redis/RMQ modules are wired.
    // Returns 200 when no checks are configured.
    return this.health.check([]);
  }
}
