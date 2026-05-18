import { Module } from '@nestjs/common';
import { AlertPublisherWorker } from './alert-publisher.worker';
import { AlertPublisherRepoDrizzle } from './alert-publisher-repo.drizzle';
import { ALERT_PUBLISHER_REPO } from './alert-publisher-repo.token';
import { ScorePushGatewayAmqp } from './score-push-gateway.amqp';
import { SCORE_PUSH_GATEWAY } from './score-push-gateway.token';

@Module({
  providers: [
    { provide: ALERT_PUBLISHER_REPO, useClass: AlertPublisherRepoDrizzle },
    { provide: SCORE_PUSH_GATEWAY, useClass: ScorePushGatewayAmqp },
    AlertPublisherWorker,
  ],
  exports: [AlertPublisherWorker],
})
export class AlertPublisherModule {}
