import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Collector } from '@dissipate/infrastructure/database/entities/collector.entity';
import { Alert } from '@dissipate/infrastructure/database/entities/alert.entity';
import { AlertPublisherWorker } from './alert-publisher.worker';
import { AlertPublisherRepo } from './alert-publisher-repo';
import { ALERT_PUBLISHER_REPO } from './alert-publisher-repo.token';
import { ScorePushGatewayAmqp } from './score-push-gateway.amqp';
import { SCORE_PUSH_GATEWAY } from './score-push-gateway.token';

@Module({
  imports: [TypeOrmModule.forFeature([Collector, Alert])],
  providers: [
    { provide: ALERT_PUBLISHER_REPO, useClass: AlertPublisherRepo },
    { provide: SCORE_PUSH_GATEWAY, useClass: ScorePushGatewayAmqp },
    AlertPublisherWorker,
  ],
  exports: [AlertPublisherWorker],
})
export class AlertPublisherModule {}
