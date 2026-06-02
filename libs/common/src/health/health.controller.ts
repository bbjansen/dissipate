import { Controller, Get, Inject, ServiceUnavailableException } from '@nestjs/common';
import { sql } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { DRIZZLE_CONNECTION } from '../../../../infrastructure/database/tokens';
import { Public } from '../decorators/public.decorator';
import { CacheService } from '../cache/cache.service';
import { RabbitmqService } from '../rabbitmq/rabbitmq.service';

@Public()
@Controller('health')
export class HealthController {
  constructor(
    @Inject(DRIZZLE_CONNECTION) private readonly db: NodePgDatabase,
    private readonly cache: CacheService,
    private readonly rabbitmq: RabbitmqService,
  ) {}

  @Get('live')
  live() {
    return { status: 'ok' };
  }

  @Get('ready')
  async ready() {
    const checks: Record<string, { status: string; error?: string }> = {};

    try {
      await this.db.execute(sql`SELECT 1`);
      checks.database = { status: 'up' };
    } catch (err) {
      checks.database = { status: 'down', error: (err as Error).message };
    }

    try {
      const probe = `health:${Date.now()}`;
      await this.cache.set(probe, '1', 5_000);
      const val = await this.cache.get<string>(probe);
      await this.cache.del(probe);
      checks.redis = val === '1' ? { status: 'up' } : { status: 'down', error: 'read-back mismatch' };
    } catch (err) {
      checks.redis = { status: 'down', error: (err as Error).message };
    }

    try {
      checks.rabbitmq = this.rabbitmq.isConnected()
        ? { status: 'up' }
        : { status: 'down', error: 'not connected' };
    } catch (err) {
      checks.rabbitmq = { status: 'down', error: (err as Error).message };
    }

    const allUp = Object.values(checks).every(c => c.status === 'up');
    if (!allUp) throw new ServiceUnavailableException({ status: 'degraded', checks });
    return { status: 'ok', checks };
  }
}
