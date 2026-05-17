import { Module } from '@nestjs/common';
import { AlertPublisherWorker } from './alert-publisher.worker';

@Module({
  providers: [AlertPublisherWorker],
  exports: [AlertPublisherWorker],
})
export class AlertPublisherModule {}
