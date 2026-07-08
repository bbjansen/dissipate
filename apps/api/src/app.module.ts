import { Logger, Module, OnModuleInit } from '@nestjs/common';
import { APP_GUARD, Reflector } from '@nestjs/core';
import { ConfigModule } from '@nestjs/config';
import { ScheduleModule } from '@nestjs/schedule';
import { ThrottlerModule } from '@nestjs/throttler';
import Redis from 'ioredis';
import { ingestionConfigSchema } from './config/ingestion-config.schema';
import { REDIS_AUTH_CONNECTION } from '@dissipate/persistence/database/tokens';
import { InfrastructureModule } from './app/modules/infrastructure/infrastructure.module';
import { ObservationModule } from './app/modules/observation/observation.module';
import { DeletionModule } from './app/modules/deletion/deletion.module';
import { CollectorAuthModule } from './app/modules/collector-auth/collector-auth.module';
import { StatsModule } from './app/modules/stats/stats.module';
import { AccountsModule } from './app/modules/accounts/accounts.module';
import { AlertsModule } from './app/modules/alerts/alerts.module';
import { NetworkModule } from './app/modules/network/network.module';
import { AuthModule } from './app/modules/auth/auth.module';
import { DashboardModule } from './app/modules/dashboard/dashboard.module';
import { EntitiesModule } from './app/modules/entities/entities.module';
import { AuditModule } from './app/modules/audit/audit.module';
import { AuditService } from './app/modules/audit/audit.service';
import { ReportsModule } from './app/modules/reports/reports.module';
import { LayoutProfilesModule } from './app/modules/layout-profiles/layout-profiles.module';
import { ConfigStoreModule } from './app/modules/config/config-store.module';
import { InvestigationsModule } from './app/modules/investigations/investigations.module';
import { XAuthModule } from './app/modules/x-auth/x-auth.module';
import { TweetSyncModule } from './app/modules/tweet-sync/tweet-sync.module';
import { NotificationsModule } from './app/modules/notifications/notifications.module';
import { ShieldModule } from './app/modules/shield/shield.module';
import { RadarModule } from './app/modules/radar/radar.module';
import { AdminModule } from './app/modules/admin/admin.module';
import { JwtAuthGuard } from '@dissipate/common/guards/jwt-auth.guard';
import { RolesGuard } from '@dissipate/common/guards/roles.guard';
import { TierGuard } from '@dissipate/common/guards/tier.guard';
import { UnifiedAuthGuard } from './app/guards/unified-auth.guard';
import { ApiKeyResolver } from './app/modules/collector-auth/resolvers/api-key.resolver';
import { TierAwareThrottlerGuard } from '@dissipate/common/guards/tier-aware-throttler.guard';

/**
 * Named throttle buckets, evaluated per-request and per-IP unless a custom
 * tracker overrides the key. @nestjs/throttler applies EVERY registered
 * throttler to EVERY route — a route-level `@Throttle({ <name>: {...} })`
 * only overrides that name's limit/ttl for that route, it does not opt in.
 * The `auth` and `privacy` limits are therefore permissive here and
 * tightened on the sensitive routes themselves (auth.controller.ts: 5/min,
 * privacy.controller.ts: 5/hour); registering them globally with tight
 * limits rate-limited the whole API to the strictest bucket (5 req/hour
 * per IP).
 *
 * `default` is the real global ceiling: one dashboard page load fans out
 * ~13 panel queries and several panels poll, so it is sized for an
 * interactive session while still blunting blind enumeration attempts.
 *
 * The TierAwareThrottlerGuard (registered below as APP_GUARD) consumes
 * these definitions and overrides limits for collector requests based on
 * subscription tier.
 */
const THROTTLER_BUCKETS = [
  { name: 'default', ttl: 60_000, limit: 300 },
  { name: 'auth', ttl: 60_000, limit: 300 },
  { name: 'privacy', ttl: 3_600_000, limit: 300 },
  // Extension enrollment mints an identity key — tight per-IP to blunt farming.
  { name: 'enroll', ttl: 60_000, limit: 5 },
];

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      validate: (config) => {
        const parsed = ingestionConfigSchema.safeParse(config);
        if (!parsed.success) throw new Error(parsed.error.toString());
        return parsed.data;
      },
    }),
    ThrottlerModule.forRoot({ throttlers: THROTTLER_BUCKETS }),
    // E §6.7: Nest 11 identifies dynamic modules by object reference, so
    // calling ScheduleModule.forRoot() in every feature module that needs
    // cron support spawns N separate ScheduleModule instances (each with
    // its own SchedulerRegistry). Register ONCE at the root; the module is
    // declared global, so feature modules pick it up without re-import.
    ScheduleModule.forRoot(),
    InfrastructureModule,
    CollectorAuthModule,
    ObservationModule,
    DeletionModule,
    StatsModule,
    AccountsModule,
    AlertsModule,
    NetworkModule,
    AuthModule,
    XAuthModule,
    TweetSyncModule,
    DashboardModule,
    EntitiesModule,
    AuditModule,
    ReportsModule,
    LayoutProfilesModule,
    ConfigStoreModule,
    InvestigationsModule,
    NotificationsModule,
    ShieldModule,
    RadarModule,
    AdminModule,
  ],
  providers: [
    {
      provide: APP_GUARD,
      // Unified front door: accepts a collector key (extension identity) OR a
      // JWT. Delegates the JWT path to JwtAuthGuard unchanged.
      // eslint-disable-next-line @typescript-eslint/no-explicit-any -- ioredis client type vs JwtAuthGuard's Redis-like contract differ on minor surface.
      useFactory: (reflector: Reflector, redis: Redis, apiKeyResolver: ApiKeyResolver) =>
        new UnifiedAuthGuard(reflector, new JwtAuthGuard(reflector, redis as any), apiKeyResolver),
      inject: [Reflector, REDIS_AUTH_CONNECTION, ApiKeyResolver],
    },
    {
      provide: APP_GUARD,
      useFactory: (reflector: Reflector) => new RolesGuard(reflector),
      inject: [Reflector],
    },
    {
      provide: APP_GUARD,
      useClass: TierGuard,
    },
    {
      provide: APP_GUARD,
      useClass: TierAwareThrottlerGuard,
    },
  ],
})
export class AppModule implements OnModuleInit {
  private readonly logger = new Logger(AppModule.name);

  constructor(private readonly auditService: AuditService) {}

  async onModuleInit() {
    try {
      await this.auditService.log({
        actor_id: 'system',
        actor_role: 'system',
        action: 'system.started',
        resource_type: 'api',
        details: { version: process.env['npm_package_version'] ?? '0.1.0' },
      });
    } catch (err) {
      this.logger.warn(`Failed to log system startup: ${err}`);
    }
  }
}
