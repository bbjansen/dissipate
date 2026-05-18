import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { ingestionConfigSchema } from './config/ingestion-config.schema';
import { InfrastructureModule } from './app/modules/infrastructure/infrastructure.module';
import { HealthModule } from './app/modules/health/health.module';
import { ObservationModule } from './app/modules/observation/observation.module';
import { DeletionModule } from './app/modules/deletion/deletion.module';
import { CollectorAuthModule } from './app/modules/collector-auth/collector-auth.module';
import { StatsModule } from './app/modules/stats/stats.module';
import { AccountsModule } from './app/modules/accounts/accounts.module';
import { AlertsModule } from './app/modules/alerts/alerts.module';
import { NetworkModule } from './app/modules/network/network.module';
import { AuthModule } from './app/modules/auth/auth.module';
import { DashboardModule } from './app/modules/dashboard/dashboard.module';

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
    InfrastructureModule,
    HealthModule,
    CollectorAuthModule,
    ObservationModule,
    DeletionModule,
    StatsModule,
    AccountsModule,
    AlertsModule,
    NetworkModule,
    AuthModule,
    DashboardModule,
  ],
})
export class AppModule {}
