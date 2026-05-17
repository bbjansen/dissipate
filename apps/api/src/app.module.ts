import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { HealthModule } from './app/modules/health/health.module';
import { ObservationModule } from './app/modules/observation/observation.module';
import { DeletionModule } from './app/modules/deletion/deletion.module';
import { CollectorAuthModule } from './app/modules/collector-auth/collector-auth.module';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    HealthModule,
    CollectorAuthModule,
    ObservationModule,
    DeletionModule,
  ],
})
export class AppModule {}
