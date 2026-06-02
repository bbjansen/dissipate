import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Alert } from '@dissipate/infrastructure/database/entities/alert.entity';
import { AlertsController } from './alerts.controller';
import { AlertsRepository } from './alerts.repository';

@Module({
  imports: [TypeOrmModule.forFeature([Alert])],
  controllers: [AlertsController],
  providers: [AlertsRepository],
})
export class AlertsModule {}
